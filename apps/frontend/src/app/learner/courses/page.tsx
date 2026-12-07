'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Award, PlayCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { CourseFallbackThumbnail } from '@/components/illustrations';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

interface EnrollmentItem {
  id: string;
  status: string;
  progressPercentage: string;
  course: {
    id: string;
    title: string;
    slug: string;
    shortDescription: string;
    thumbnailUrl?: string | null;
    difficulty: string;
    category: { name: string };
  };
  certificate?: { id: string } | null;
}

export default function LearnerMyCoursesPage() {
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED'>('ALL');
  const { data, isLoading } = useQuery({
    queryKey: ['my-enrollments'],
    queryFn: () => apiFetch<{ enrollments: EnrollmentItem[] }>('/enrollments'),
  });

  const enrollments = (data?.enrollments ?? []).filter((e) =>
    filter === 'ALL' ? true : e.status === filter
  );

  return (
    <PortalShell
      portalTitle="Learner Portal"
      sections={learnerSections}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'My Learning' }]}
    >
      <PageHeader
        title="My Learning"
        description="Resume in-progress courses or review completed programs."
        actions={
          <div className="flex gap-2">
            {(['ALL', 'ACTIVE', 'COMPLETED'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  filter === f
                    ? 'bg-[#0D9488] text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {f === 'ALL' ? 'All' : f === 'ACTIVE' ? 'In Progress' : 'Completed'}
              </button>
            ))}
          </div>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </div>
      ) : enrollments.length === 0 ? (
        <EmptyState
          title="No courses in this view"
          description="Enroll in a published course from Explore Courses to start learning."
          action={
            <Link href="/courses" className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white">
              Explore Courses
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {enrollments.map((enr) => {
            const pct = Number(enr.progressPercentage);
            return (
              <div key={enr.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                {enr.course.thumbnailUrl ? (
                  <img src={enr.course.thumbnailUrl} alt={enr.course.title} className="h-40 w-full object-cover" />
                ) : (
                  <CourseFallbackThumbnail category={enr.course.category.name} title={enr.course.title} className="h-40 w-full" />
                )}
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#0D9488]">{enr.course.category.name}</span>
                      <StatusBadge status={enr.status} />
                    </div>
                    <h2 className="mt-2.5 text-base font-bold text-zinc-900">{enr.course.title}</h2>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">{enr.course.shortDescription}</p>
                  </div>
                  <div className="mt-5 space-y-3">
                    <ProgressBar value={pct} showLabel />
                    <div className="flex gap-2">
                      <Link
                        href={`/learn/${enr.course.id}`}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0D9488] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                      >
                        <PlayCircle className="h-4 w-4" />
                        {enr.status === 'COMPLETED' ? 'Review Course' : 'Continue Learning'}
                      </Link>
                      {enr.certificate && (
                        <Link
                          href="/learner/certificates"
                          className="inline-flex items-center justify-center rounded-xl border border-teal-200 bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E]"
                        >
                          <Award className="h-4 w-4" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </PortalShell>
  );
}
