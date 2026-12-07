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
  Clock,
  Compass,
  FileCheck2,
  Search,
  Sparkles,
} from 'lucide-react';
import { formatPaiseToINR } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';

interface CourseSummary {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  thumbnailUrl?: string | null;
  difficulty: string;
  durationMinutes: number;
  isFree: boolean;
  pricePaise: number;
  category: { id: string; name: string; slug: string };
  author: { id: string; fullName: string };
}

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
    queryFn: () => apiFetch<{ courses: CourseSummary[] }>('/courses?limit=6'),
  });

  const { data: categoriesData } = useQuery({
    queryKey: ['public-categories'],
    queryFn: () => apiFetch<{ categories: CategorySummary[] }>('/categories'),
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/courses?search=${encodeURIComponent(q)}` : '/courses');
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  Structured Learning & Verified Assessments
                </div>
                <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
                  Master practical skills with clarity and structure.
                </h1>
                <p className="mt-4 max-w-2xl text-lg text-slate-600">
                  EduSphere brings together curated video and text lessons, timed assessments,
                  rubric-evaluated assignments, and verifiable completion certificates in one focused
                  workspace.
                </p>

                <form onSubmit={handleSearch} className="mt-8 flex max-w-xl flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-3.5 left-3.5 h-5 w-5 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search courses (e.g., Python, SQL, Web)..."
                      className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-4 pl-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
                  >
                    Search Courses
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <div className="mt-6 flex flex-wrap items-center gap-6 text-sm text-slate-600">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-indigo-600" />
                    Self-paced & sequential modules
                  </span>
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-indigo-600" />
                    Rubric-based project feedback
                  </span>
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-indigo-600" />
                    QR-verified certificates
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-sm">
                  <div className="space-y-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                          <BookOpen className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">Guided Curriculum</p>
                          <p className="text-xs text-slate-500">Topics, video lessons, and downloadable resources</p>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                          <FileCheck2 className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">Assessments & Rubrics</p>
                          <p className="text-xs text-slate-500">Timed quizzes and transparent criterion feedback</p>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                          <Award className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">Verified Credentials</p>
                          <p className="text-xs text-slate-500">Instant PDF certificates with public QR verification</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Popular Categories */}
        <section id="categories" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Popular Categories</h2>
              <p className="mt-1 text-sm text-slate-600">Browse courses organized by discipline.</p>
            </div>
            <Link href="/courses" className="text-sm font-medium text-indigo-600 hover:underline">
              View all courses
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(categoriesData?.categories ?? []).map((cat) => (
              <Link
                key={cat.id}
                href={`/courses?category=${encodeURIComponent(cat.slug)}`}
                className="group rounded-xl border border-slate-200 bg-white p-5 transition-all hover:border-indigo-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <Compass className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {cat._count?.courses ?? 0} courses
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900 group-hover:text-indigo-600">
                  {cat.name}
                </h3>
                {cat.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{cat.description}</p>
                )}
              </Link>
            ))}
          </div>
        </section>

        {/* Featured Courses */}
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Featured Courses</h2>
              <p className="mt-1 text-sm text-slate-600">Start learning with structured, hands-on programs.</p>
            </div>
            <Link href="/courses" className="text-sm font-medium text-indigo-600 hover:underline">
              Explore catalog →
            </Link>
          </div>

          {coursesLoading ? (
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
              ))}
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {(coursesData?.courses ?? []).map((course) => (
                <Link
                  key={course.id}
                  href={`/courses/${course.slug}`}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all hover:border-indigo-300 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {course.category.name}
                      </span>
                      <span className="text-xs font-medium text-slate-500">{course.difficulty}</span>
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-slate-900">{course.title}</h3>
                    <p className="mt-2 line-clamp-2 text-sm text-slate-600">{course.shortDescription}</p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Clock className="h-4 w-4" />
                      {Math.round(course.durationMinutes / 60)}h
                    </span>
                    <span className="font-semibold text-indigo-600">
                      {course.isFree ? 'Free' : formatPaiseToINR(course.pricePaise)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-t border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-slate-900">How EduSphere Works</h2>
              <p className="mt-2 text-sm text-slate-600">Four clear steps from enrollment to verified mastery.</p>
            </div>
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-4">
              {[
                { step: '01', title: 'Enroll in a Course', desc: 'Choose from free or paid courses tailored to your skill level.' },
                { step: '02', title: 'Complete Lessons', desc: 'Follow video and text lessons with persistent progress tracking.' },
                { step: '03', title: 'Pass Assessments', desc: 'Demonstrate mastery through timed quizzes and practical assignments.' },
                { step: '04', title: 'Earn Your Certificate', desc: 'Download a verifiable PDF certificate with a unique QR code.' },
              ].map((item) => (
                <div key={item.step} className="rounded-xl border border-slate-200 bg-slate-50 p-6">
                  <span className="text-xs font-bold tracking-wider text-indigo-600">STEP {item.step}</span>
                  <h3 className="mt-2 text-base font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-600">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-6 rounded-2xl bg-indigo-600 px-8 py-12 text-white md:flex-row">
            <div>
              <h2 className="text-2xl font-bold">Ready to start learning?</h2>
              <p className="mt-1 text-sm text-indigo-100">
                Create your free learner account and explore our published courses today.
              </p>
            </div>
            <div className="flex gap-3">
              <Link
                href="/register"
                className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-indigo-600 hover:bg-indigo-50"
              >
                Get Started Free
              </Link>
              <Link
                href="/courses"
                className="rounded-xl border border-indigo-400 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Browse Courses
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
