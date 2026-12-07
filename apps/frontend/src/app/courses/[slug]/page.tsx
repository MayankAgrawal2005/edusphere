'use client';

import React, { use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookOpen, CheckCircle2, Clock, Lock, PlayCircle } from 'lucide-react';
import { formatPaiseToINR } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';

interface CourseDetailResponse {
  course: {
    id: string;
    title: string;
    slug: string;
    shortDescription: string;
    detailedDescription: string;
    difficulty: string;
    durationMinutes: number;
    isFree: boolean;
    pricePaise: number;
    learningOutcomes: string[];
    requirements: string[];
    category: { name: string };
    author: { fullName: string };
    prerequisites: Array<{ prerequisiteCourse: { id: string; title: string; slug: string } }>;
    topics: Array<{
      id: string;
      title: string;
      lessons: Array<{ id: string; title: string; type: string; durationSeconds: number; isFreePreview: boolean }>;
    }>;
  };
  enrollment: { id: string; status: string; progressPercentage: string } | null;
}

export default function CourseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['course-detail', slug],
    queryFn: () => apiFetch<CourseDetailResponse>(`/courses/${slug}`),
  });

  const enrollFree = useMutation({
    mutationFn: (courseId: string) =>
      apiFetch<{ enrollment: { id: string }; message: string }>('/enrollments', {
        method: 'POST',
        body: JSON.stringify({ courseId }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['course-detail', slug] });
      router.push(`/learn/${data?.course.id}`);
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to complete enrollment.');
    },
  });

  const startPaidCheckout = useMutation({
    mutationFn: (courseId: string) =>
      apiFetch<{
        order: { providerOrderId: string; amountPaise: number; currency: string };
        razorpayKeyId: string;
        courseTitle: string;
      }>('/payments/orders', {
        method: 'POST',
        body: JSON.stringify({ courseId }),
      }),
    onSuccess: async (orderData) => {
      if (typeof window === 'undefined') return;
      const win = window as unknown as {
        Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
      };
      if (!win.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Razorpay Checkout'));
          document.body.appendChild(script);
        });
      }

      const RazorpayCtor = (
        window as unknown as {
          Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
        }
      ).Razorpay;

      const rzp = new RazorpayCtor({
        key: orderData.razorpayKeyId,
        amount: orderData.order.amountPaise,
        currency: orderData.order.currency,
        name: 'EduSphere',
        description: orderData.courseTitle,
        order_id: orderData.order.providerOrderId,
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verified = await apiFetch<{ message: string }>('/payments/verify', {
              method: 'POST',
              body: JSON.stringify({
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            toast.success(verified.message);
            void queryClient.invalidateQueries({ queryKey: ['course-detail', slug] });
            router.push(`/learn/${data?.course.id}`);
          } catch (err) {
            toast.error(err instanceof ApiClientError ? err.message : 'Payment verification failed.');
          }
        },
        modal: {
          ondismiss: () => {
            toast.warning('You cancelled the payment. Your course enrollment has not been activated.');
          },
        },
        theme: { color: '#4F46E5' },
      });
      rzp.open();
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to initiate payment.');
    },
  });

  const handleEnrollClick = () => {
    if (!user) {
      router.push(`/login?redirect=/courses/${slug}`);
      return;
    }
    if (!data) return;
    if (data.course.isFree) {
      enrollFree.mutate(data.course.id);
    } else {
      startPaidCheckout.mutate(data.course.id);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {isLoading ? (
          <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ) : error || !data ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="text-sm font-medium text-red-800">
              {error instanceof Error ? error.message : 'Course could not be found.'}
            </p>
            <Link href="/courses" className="mt-3 inline-block text-sm font-medium text-indigo-600 hover:underline">
              Back to Explore Courses
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
                <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                  {data.course.category.name} · {data.course.difficulty}
                </span>
                <h1 className="mt-4 text-3xl font-bold text-slate-900">{data.course.title}</h1>
                <p className="mt-3 text-base text-slate-600">{data.course.shortDescription}</p>
                <p className="mt-4 text-sm leading-relaxed text-slate-600">
                  {data.course.detailedDescription}
                </p>
                <div className="mt-6 flex flex-wrap gap-6 text-sm text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4" />
                    {Math.round(data.course.durationMinutes / 60)} hours
                  </span>
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="h-4 w-4" />
                    {data.course.topics.reduce((a, t) => a + t.lessons.length, 0)} lessons
                  </span>
                  <span>Created by {data.course.author.fullName}</span>
                </div>
              </div>

              {data.course.learningOutcomes.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <h2 className="text-lg font-semibold text-slate-900">What you will learn</h2>
                  <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {data.course.learningOutcomes.map((o) => (
                      <li key={o} className="flex items-start gap-2 text-sm text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{o}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="text-lg font-semibold text-slate-900">Course Curriculum</h2>
                <div className="mt-4 space-y-4">
                  {data.course.topics.map((topic) => (
                    <div key={topic.id} className="rounded-xl border border-slate-200">
                      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900">
                        {topic.title}
                      </div>
                      <ul className="divide-y divide-slate-100">
                        {topic.lessons.map((lesson) => (
                          <li key={lesson.id} className="flex items-center justify-between px-4 py-3 text-sm">
                            <span className="flex items-center gap-2.5 text-slate-700">
                              {lesson.isFreePreview ? (
                                <PlayCircle className="h-4 w-4 text-indigo-600" />
                              ) : (
                                <Lock className="h-4 w-4 text-slate-400" />
                              )}
                              {lesson.title}
                            </span>
                            <span className="text-xs text-slate-500">
                              {Math.ceil(lesson.durationSeconds / 60)} min
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-1">
              <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-sm font-medium text-slate-500">Course Fee</p>
                <p className="mt-1 text-3xl font-bold text-slate-900">
                  {data.course.isFree ? 'Free' : formatPaiseToINR(data.course.pricePaise)}
                </p>

                {data.enrollment ? (
                  <Link
                    href={`/learn/${data.course.id}`}
                    className="mt-6 block w-full rounded-xl bg-indigo-600 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    Continue Learning ({data.enrollment.progressPercentage}%)
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={enrollFree.isPending || startPaidCheckout.isPending}
                    onClick={handleEnrollClick}
                    className="mt-6 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {enrollFree.isPending || startPaidCheckout.isPending
                      ? 'Processing...'
                      : data.course.isFree
                        ? 'Enroll for Free'
                        : `Enroll Now (${formatPaiseToINR(data.course.pricePaise)})`}
                  </button>
                )}

                {data.course.prerequisites.length > 0 && (
                  <div className="mt-6 border-t border-slate-100 pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Prerequisites
                    </p>
                    <ul className="mt-2 space-y-1 text-sm text-slate-700">
                      {data.course.prerequisites.map((p) => (
                        <li key={p.prerequisiteCourse.id}>
                          <Link
                            href={`/courses/${p.prerequisiteCourse.slug}`}
                            className="text-indigo-600 hover:underline"
                          >
                            {p.prerequisiteCourse.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
