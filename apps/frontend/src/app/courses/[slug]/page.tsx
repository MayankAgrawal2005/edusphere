'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  PlayCircle,
  User,
} from 'lucide-react';
import { formatPaiseToINR } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { CourseFallbackThumbnail } from '@/components/illustrations';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonCard } from '@/components/ui/Skeleton';

interface CourseDetailResponse {
  course: {
    id: string;
    title: string;
    slug: string;
    shortDescription: string;
    detailedDescription: string;
    thumbnailUrl?: string | null;
    difficulty: string;
    durationMinutes: number;
    isFree: boolean;
    pricePaise: number;
    certificateEnabled: boolean;
    learningOutcomes: string[];
    requirements: string[];
    category: { name: string };
    author: { fullName: string; profile?: { headline?: string | null; bio?: string | null } | null };
    prerequisites: Array<{ prerequisiteCourse: { id: string; title: string; slug: string } }>;
    topics: Array<{
      id: string;
      title: string;
      lessons: Array<{ id: string; title: string; type: string; durationSeconds: number; isFreePreview: boolean }>;
    }>;
    assessments: Array<{ id: string; title: string; timeLimitMinutes: number; maxAttempts: number; passingPercentage: string }>;
  };
  enrollment: { id: string; status: string; progressPercentage: string } | null;
}

export default function CourseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'overview' | 'curriculum' | 'assessments' | 'instructor'>('overview');
  const [openTopicIds, setOpenTopicIds] = useState<Record<string, boolean>>({});

  const { data, isLoading, error, refetch } = useQuery({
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
        theme: { color: '#0D9488' },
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
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              <SkeletonCard />
              <SkeletonCard />
            </div>
            <SkeletonCard />
          </div>
        ) : error || !data ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Course could not be found.'}
            onRetry={() => void refetch()}
          />
        ) : (
          <>
            {/* Hero Banner */}
            <div className="mb-8 rounded-3xl border border-teal-200/70 bg-gradient-to-br from-[#F0FDFA] via-white to-[#F5F3FF] p-6 sm:p-8">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Link href="/courses" className="hover:text-[#0D9488]">Courses</Link>
                <span>/</span>
                <span className="text-[#0D9488] font-semibold">{data.course.category.name}</span>
              </div>
              <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-900 sm:text-4xl">
                {data.course.title}
              </h1>
              <p className="mt-3 max-w-3xl text-base text-slate-600">{data.course.shortDescription}</p>
              <div className="mt-5 flex flex-wrap gap-5 text-xs font-semibold text-slate-700">
                <span className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-[#0D9488]" />
                  {Math.max(1, Math.round(data.course.durationMinutes / 60))} hours
                </span>
                <span className="flex items-center gap-1.5">
                  <BookOpen className="h-4 w-4 text-[#0D9488]" />
                  {data.course.topics.reduce((a, t) => a + t.lessons.length, 0)} lessons
                </span>
                <span className="flex items-center gap-1.5">
                  <User className="h-4 w-4 text-[#0D9488]" />
                  Author: {data.course.author.fullName}
                </span>
                {data.course.certificateEnabled && (
                  <span className="flex items-center gap-1.5 text-[#0F766E]">
                    <Award className="h-4 w-4" />
                    Certificate Included
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
              <div className="lg:col-span-2 space-y-6">
                {/* Tabs */}
                <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                  {(
                    [
                      ['overview', 'Overview'],
                      ['curriculum', 'Curriculum'],
                      ['assessments', 'Assessments'],
                      ['instructor', 'Instructor'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                        activeTab === id
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {activeTab === 'overview' && (
                  <div className="space-y-6">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6">
                      <h2 className="text-lg font-bold text-zinc-900">About This Course</h2>
                      <p className="mt-3 text-sm leading-relaxed text-slate-600">
                        {data.course.detailedDescription}
                      </p>
                    </div>
                    {data.course.learningOutcomes.length > 0 && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-6">
                        <h2 className="text-lg font-bold text-zinc-900">What You Will Learn</h2>
                        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {data.course.learningOutcomes.map((o) => (
                            <li key={o} className="flex items-start gap-2.5 text-sm text-slate-700">
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                              <span>{o}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {data.course.requirements.length > 0 && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-6">
                        <h2 className="text-lg font-bold text-zinc-900">Requirements</h2>
                        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
                          {data.course.requirements.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'curriculum' && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6">
                    <h2 className="text-lg font-bold text-zinc-900">Course Curriculum</h2>
                    <div className="mt-4 space-y-3">
                      {data.course.topics.map((topic, idx) => {
                        const isOpen = openTopicIds[topic.id] ?? idx === 0;
                        return (
                          <div key={topic.id} className="overflow-hidden rounded-xl border border-slate-200">
                            <button
                              type="button"
                              onClick={() => setOpenTopicIds((m) => ({ ...m, [topic.id]: !isOpen }))}
                              className="flex w-full items-center justify-between bg-slate-50 px-4 py-3 text-left text-sm font-bold text-zinc-900 hover:bg-slate-100"
                            >
                              <span>{topic.title}</span>
                              {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </button>
                            {isOpen && (
                              <ul className="divide-y divide-slate-100">
                                {topic.lessons.map((lesson) => (
                                  <li key={lesson.id} className="flex items-center justify-between px-4 py-3 text-sm">
                                    <span className="flex items-center gap-2.5 text-slate-700">
                                      {lesson.isFreePreview ? (
                                        <PlayCircle className="h-4 w-4 text-[#0D9488]" />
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
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeTab === 'assessments' && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6">
                    <h2 className="text-lg font-bold text-zinc-900">Assessments</h2>
                    {data.course.assessments.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">No published assessments in this course yet.</p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {data.course.assessments.map((a) => (
                          <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                            <p className="font-bold text-zinc-900">{a.title}</p>
                            <p className="mt-1 text-xs text-slate-600">
                              Time Limit: {a.timeLimitMinutes} min · Max Attempts: {a.maxAttempts} · Pass: {a.passingPercentage}%
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'instructor' && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6">
                    <h2 className="text-lg font-bold text-zinc-900">Course Author</h2>
                    <p className="mt-3 text-base font-bold text-[#0D9488]">{data.course.author.fullName}</p>
                    {data.course.author.profile?.headline && (
                      <p className="text-sm font-medium text-slate-600">{data.course.author.profile.headline}</p>
                    )}
                    {data.course.author.profile?.bio && (
                      <p className="mt-2 text-sm text-slate-600">{data.course.author.profile.bio}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Enrollment Card */}
              <div className="lg:col-span-1">
                <div className="sticky top-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md">
                  {data.course.thumbnailUrl ? (
                    <img src={data.course.thumbnailUrl} alt={data.course.title} className="h-44 w-full object-cover" />
                  ) : (
                    <CourseFallbackThumbnail category={data.course.category.name} title={data.course.title} />
                  )}
                  <div className="p-6">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Course Fee</p>
                    <p className="mt-1 text-3xl font-extrabold text-zinc-900">
                      {data.course.isFree ? 'Free' : formatPaiseToINR(data.course.pricePaise)}
                    </p>

                    {data.enrollment ? (
                      <Link
                        href={`/learn/${data.course.id}`}
                        className="mt-5 block w-full rounded-xl bg-[#0D9488] px-4 py-3 text-center text-sm font-semibold text-white hover:bg-[#0F766E]"
                      >
                        {data.enrollment.status === 'COMPLETED'
                          ? 'Review Course'
                          : `Continue Learning (${data.enrollment.progressPercentage}%)`}
                      </Link>
                    ) : (
                      <LoadingButton
                        type="button"
                        loading={enrollFree.isPending || startPaidCheckout.isPending}
                        loadingText="Processing Enrollment..."
                        onClick={handleEnrollClick}
                        className="mt-5 w-full"
                      >
                        {data.course.isFree
                          ? 'Enroll for Free'
                          : `Enroll Now (${formatPaiseToINR(data.course.pricePaise)})`}
                      </LoadingButton>
                    )}

                    {data.course.prerequisites.length > 0 && (
                      <div className="mt-5 border-t border-slate-100 pt-4">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Prerequisites</p>
                        <ul className="mt-2 space-y-1 text-sm">
                          {data.course.prerequisites.map((p) => (
                            <li key={p.prerequisiteCourse.id}>
                              <Link
                                href={`/courses/${p.prerequisiteCourse.slug}`}
                                className="font-medium text-[#0D9488] hover:underline"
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
            </div>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
