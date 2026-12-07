'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  FileCheck2,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { HeroLearningIllustration } from '@/components/illustrations';
import { CourseCard, CourseCardData } from '@/components/ui/CourseCard';
import { SkeletonCard } from '@/components/ui/Skeleton';

interface CategorySummary {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  _count?: { courses: number };
}

export default function HomePage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');

  const { data: coursesData, isLoading: coursesLoading } = useQuery({
    queryKey: ['public-featured-courses'],
    queryFn: () => apiFetch<{ courses: CourseCardData[] }>('/courses?limit=6'),
    staleTime: 60_000,
  });

  const { data: categoriesData } = useQuery({
    queryKey: ['public-categories'],
    queryFn: () => apiFetch<{ categories: CategorySummary[] }>('/categories'),
    staleTime: 120_000,
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/courses?search=${encodeURIComponent(q)}` : '/courses');
  };

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />

      <main className="flex-1">
        {/* Hero Section with Pastel Mint + Lavender Tint & Ambient Glow */}
        <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-[#F0FDFA] via-white to-[#F5F3FF]">
          <div aria-hidden="true" className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-teal-200/35 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-violet-200/30 blur-3xl" />
          <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="animate-fade-in-up inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/95 px-4 py-1.5 text-xs font-bold text-[#0D9488] shadow-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  Structured Learning & Verified Mastery
                </div>
                <h1 className="animate-fade-in-up stagger-1 mt-5 text-4xl font-extrabold tracking-tight text-zinc-900 sm:text-5xl lg:text-[60px] lg:leading-[1.06]">
                  Learn with structure. Prove skills with{' '}
                  <span className="bg-gradient-to-r from-[#0D9488] to-[#0F766E] bg-clip-text text-transparent">
                    verified mastery.
                  </span>
                </h1>
                <p className="animate-fade-in-up stagger-2 mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-[18px]">
                  EduSphere combines guided video and text lessons, timed assessments, rubric-evaluated
                  assignments, and QR-verifiable certificates in a calm, distraction-free workspace.
                </p>

                <form onSubmit={handleSearch} className="animate-fade-in-up stagger-3 mt-8 flex max-w-xl flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-3.5 left-4 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search courses (e.g., Python, SQL, Web)..."
                      className="w-full rounded-xl border border-slate-300 bg-white py-3.5 pr-4 pl-10 text-sm text-zinc-900 shadow-xs placeholder:text-slate-400 transition focus:border-[#0D9488] focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn-press inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E] hover:shadow-md"
                  >
                    Explore Courses
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <div className="animate-fade-in-up stagger-4 mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href="/register"
                    className="btn-press rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-zinc-900 hover:border-[#0D9488] hover:bg-slate-50"
                  >
                    Start Learning Free
                  </Link>
                  <div className="flex flex-wrap items-center gap-4 text-[13px] font-medium text-slate-600 pl-1">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                      Sequential unlocking
                    </span>
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                      Rubric grading
                    </span>
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                      QR certificates
                    </span>
                  </div>
                </div>
              </div>

              <div className="relative lg:col-span-5 animate-scale-in">
                <div className="relative rounded-3xl border border-teal-100/90 bg-white/80 p-4 shadow-xl backdrop-blur-sm">
                  <HeroLearningIllustration />
                  <div className="animate-float-delayed absolute -top-4 -right-2 hidden rounded-2xl border border-violet-200/80 bg-white px-3.5 py-2.5 shadow-md sm:flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F5F3FF] text-violet-600">
                      <FileCheck2 className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-zinc-900">Rubric & MCQ Engine</p>
                      <p className="text-[11px] text-slate-500">Deterministic grading</p>
                    </div>
                  </div>
                  <div className="animate-float-slow absolute -bottom-4 -left-3 hidden rounded-2xl border border-teal-200 bg-white px-4 py-3 shadow-md sm:flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0D9488]">
                      <Award className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-zinc-900">QR-Verified Certificate</p>
                      <p className="text-[11px] text-slate-500">Issued upon completion</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Popular Categories */}
        <section id="categories" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900">Popular Categories</h2>
              <p className="mt-1 text-sm text-slate-600">Explore structured tracks across core disciplines.</p>
            </div>
            <Link href="/courses" className="text-sm font-semibold text-[#0D9488] hover:underline">
              View all courses →
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(categoriesData?.categories ?? []).map((cat, idx) => {
              const pastels = [
                'bg-[#F0FDFA] border-teal-200/70',
                'bg-[#FFF7ED] border-orange-200/70',
                'bg-[#F5F3FF] border-violet-200/70',
                'bg-[#FFFBEB] border-amber-200/70',
              ];
              return (
                <Link
                  key={cat.id}
                  href={`/courses?category=${encodeURIComponent(cat.slug)}`}
                  className={`group rounded-2xl border p-5 transition-all hover:-translate-y-0.5 hover:shadow-md ${pastels[idx % pastels.length]}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0D9488] shadow-xs">
                      <Compass className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {cat._count?.courses ?? 0} courses
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-zinc-900 group-hover:text-[#0D9488]">
                    {cat.name}
                  </h3>
                  {cat.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">{cat.description}</p>
                  )}
                </Link>
              );
            })}
          </div>
        </section>

        {/* Featured Courses */}
        <section className="border-t border-slate-200 bg-[#F8FAFC] py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-zinc-900">Featured Courses</h2>
                <p className="mt-1 text-sm text-slate-600">Published programs ready for enrollment.</p>
              </div>
              <Link href="/courses" className="text-sm font-semibold text-[#0D9488] hover:underline">
                Browse catalog →
              </Link>
            </div>

            {coursesLoading ? (
              <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <SkeletonCard key={i} />
                ))}
              </div>
            ) : (
              <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {(coursesData?.courses ?? []).map((course) => (
                  <CourseCard key={course.id} course={course} />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Learning Benefits & How It Works */}
        <section id="how-it-works" className="bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
                How EduSphere Works
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                From enrollment to verified credential in four clear stages.
              </p>
            </div>
            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-4">
              {[
                {
                  step: '01',
                  title: 'Enroll in a Course',
                  desc: 'Choose from free or paid courses with clear prerequisites and outcomes.',
                  icon: <BookOpen className="h-5 w-5" />,
                  bg: 'bg-[#F0FDFA] border-teal-200/70',
                },
                {
                  step: '02',
                  title: 'Complete Lessons',
                  desc: 'Learn through video and formatted lessons with persistent progress.',
                  icon: <CheckCircle2 className="h-5 w-5" />,
                  bg: 'bg-[#FFF7ED] border-orange-200/70',
                },
                {
                  step: '03',
                  title: 'Pass Evaluations',
                  desc: 'Complete timed MCQ assessments and rubric-graded assignments.',
                  icon: <FileCheck2 className="h-5 w-5" />,
                  bg: 'bg-[#F5F3FF] border-violet-200/70',
                },
                {
                  step: '04',
                  title: 'Earn Certificate',
                  desc: 'Download your A4 PDF certificate with a public QR verification link.',
                  icon: <QrCode className="h-5 w-5" />,
                  bg: 'bg-[#FFFBEB] border-amber-200/70',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className={`group rounded-2xl border p-6 transition-all duration-200 hover:-translate-y-1 hover:shadow-md ${item.bg}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#0D9488] shadow-xs transition-transform duration-200 group-hover:scale-105">
                      {item.icon}
                    </span>
                    <span className="text-xs font-bold tracking-wider text-slate-500">STEP {item.step}</span>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-zinc-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Verified Credentials Highlight */}
        <section className="border-t border-slate-200 bg-[#F0FDFA]/60 py-14">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-8 px-4 sm:px-6 md:flex-row lg:px-8">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#0D9488] border border-teal-200">
                <ShieldCheck className="h-4 w-4" />
                Tamper-Resistant Verification
              </div>
              <h2 className="mt-3 text-2xl font-bold text-zinc-900">
                Every certificate is backed by real completion records.
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Certificates are issued only after all mandatory lessons, assessments, and assignments
                pass backend eligibility checks, and each PDF embeds a live verification QR code.
              </p>
            </div>
            <Link
              href="/verify/EDU-2026-PY101-0001"
              className="rounded-xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors"
            >
              Preview Sample Verification
            </Link>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-6 rounded-3xl bg-[#0D9488] px-8 py-12 text-white shadow-md md:flex-row">
            <div>
              <h2 className="text-2xl font-bold sm:text-3xl">Ready to start learning?</h2>
              <p className="mt-1.5 text-sm text-teal-50">
                Create your learner account in seconds and explore our published catalog.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/register"
                className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#0F766E] hover:bg-teal-50"
              >
                Create Learner Account
              </Link>
              <Link
                href="/courses"
                className="rounded-xl border border-teal-300/60 px-5 py-3 text-sm font-semibold text-white hover:bg-[#0F766E]"
              >
                Explore Courses
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
