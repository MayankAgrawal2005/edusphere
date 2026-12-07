'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Clock, Search } from 'lucide-react';
import { formatPaiseToINR } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';

interface CourseItem {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  difficulty: string;
  durationMinutes: number;
  isFree: boolean;
  pricePaise: number;
  category: { id: string; name: string; slug: string };
}

function CoursesCatalogInner() {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [category, setCategory] = useState(searchParams.get('category') ?? '');
  const [difficulty, setDifficulty] = useState('');
  const [pricing, setPricing] = useState('');
  const [sort, setSort] = useState('newest');

  const { data: catData } = useQuery({
    queryKey: ['public-categories'],
    queryFn: () => apiFetch<{ categories: Array<{ id: string; name: string; slug: string }> }>('/categories'),
  });

  const queryStr = new URLSearchParams({
    ...(search ? { search } : {}),
    ...(category ? { category } : {}),
    ...(difficulty ? { difficulty } : {}),
    ...(pricing ? { pricing } : {}),
    sort,
  }).toString();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['catalog-courses', queryStr],
    queryFn: () => apiFetch<{ courses: CourseItem[] }>(`/courses?${queryStr}`),
  });

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Explore Courses</h1>
        <p className="mt-1 text-sm text-slate-600">
          Filter by category, level, or pricing to find your next course.
        </p>
      </div>

      {/* Filters */}
      <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-5">
        <div className="relative md:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or topic..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Categories</option>
          {(catData?.categories ?? []).map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Levels</option>
          <option value="BEGINNER">Beginner</option>
          <option value="INTERMEDIATE">Intermediate</option>
          <option value="ADVANCED">Advanced</option>
        </select>
        <div className="flex gap-2">
          <select
            value={pricing}
            onChange={(e) => setPricing(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Free & Paid</option>
            <option value="free">Free</option>
            <option value="paid">Paid</option>
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="newest">Newest</option>
            <option value="title">Title A-Z</option>
            <option value="price_asc">Price: Low to High</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : error ? (
        <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm font-medium text-red-800">
            {error instanceof Error ? error.message : 'Unable to load courses.'}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      ) : (data?.courses ?? []).length === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-12 text-center">
          <p className="text-base font-medium text-slate-900">No courses match your filters</p>
          <p className="mt-1 text-sm text-slate-500">Try clearing your search or selecting another category.</p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {data!.courses.map((course) => (
            <Link
              key={course.id}
              href={`/courses/${course.slug}`}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all hover:border-indigo-300 hover:shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                    {course.category.name}
                  </span>
                  <span className="text-xs font-medium text-slate-500">{course.difficulty}</span>
                </div>
                <h2 className="mt-4 text-lg font-semibold text-slate-900">{course.title}</h2>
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
    </main>
  );
}

export default function CoursesPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <Suspense fallback={<div className="mx-auto max-w-7xl p-10 text-sm text-slate-500">Loading courses...</div>}>
        <CoursesCatalogInner />
      </Suspense>
      <Footer />
    </div>
  );
}
