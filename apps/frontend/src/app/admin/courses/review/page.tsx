'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';

export default function AdminCourseReviewQueuePage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-review-queue'],
    queryFn: () =>
      apiFetch<{
        courses: Array<{
          id: string;
          title: string;
          shortDescription: string;
          status: string;
          category: { name: string };
          author: { fullName: string };
        }>;
      }>('/courses?scope=admin&status=IN_REVIEW'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[
        { label: 'Admin', href: '/admin' },
        { label: 'Course Review' },
      ]}
    >
      <PageHeader
        title="Course Review Queue"
        description="Inspect full curriculum, lessons, assessments, and rubrics before publishing."
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <ErrorState message={error instanceof Error ? error.message : 'Unable to load review queue.'} onRetry={() => void refetch()} />
      ) : (data?.courses ?? []).length === 0 ? (
        <EmptyState
          title="No courses awaiting review"
          description="All submitted courses have been reviewed. Check All Courses to inspect published or draft courses."
          action={
            <Link href="/admin/courses" className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white">
              View All Courses
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {data!.courses.map((c) => (
            <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0D9488]">{c.category.name}</span>
                <StatusBadge status={c.status} />
              </div>
              <h2 className="mt-3 text-lg font-bold text-zinc-900">{c.title}</h2>
              <p className="mt-1.5 text-sm text-slate-600">{c.shortDescription}</p>
              <p className="mt-3 text-xs text-slate-500">Author: {c.author.fullName}</p>
              <div className="mt-5">
                <Link
                  href={`/admin/courses/review/${c.id}`}
                  className="inline-block rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                >
                  Open Full Course Review →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
