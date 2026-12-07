'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { CourseCard, CourseCardData } from '@/components/ui/CourseCard';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SearchInput } from '@/components/ui/SearchInput';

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
    staleTime: 120_000,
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
    queryFn: () => apiFetch<{ courses: CourseCardData[] }>(`/courses?${queryStr}`),
    staleTime: 30_000,
  });

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-teal-200/70 bg-gradient-to-r from-[#F0FDFA] via-white to-[#F5F3FF] p-6 sm:p-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-zinc-900">Explore Courses</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Filter by category, difficulty level, or pricing to find your next structured learning track.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-5">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by title or topic..."
            className="md:col-span-2"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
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
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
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
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
            >
              <option value="">Free & Paid</option>
              <option value="free">Free</option>
              <option value="paid">Paid</option>
            </select>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
            >
              <option value="newest">Newest</option>
              <option value="title">Title A-Z</option>
              <option value="price_asc">Price: Low to High</option>
            </select>
          </div>
        </div>
      </div>

      <div className="mt-8">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : error ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Unable to load courses.'}
            onRetry={() => void refetch()}
          />
        ) : (data?.courses ?? []).length === 0 ? (
          <EmptyState
            title="No courses match your filters"
            description="Try clearing your search query or selecting another category."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory('');
                  setDifficulty('');
                  setPricing('');
                }}
                className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
              >
                Reset Filters
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {data!.courses.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

export default function CoursesPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      <Navbar />
      <Suspense fallback={<div className="mx-auto max-w-7xl p-10 text-sm text-slate-500">Loading courses...</div>}>
        <CoursesCatalogInner />
      </Suspense>
      <Footer />
    </div>
  );
}
