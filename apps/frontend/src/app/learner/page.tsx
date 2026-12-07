'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Award, BookOpen, Calendar, CheckCircle2, PlayCircle } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { StatCard } from '@/components/ui/StatCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';

interface EnrollmentItem {
  id: string;
  status: string;
  progressPercentage: string;
  course: {
    id: string;
    title: string;
    slug: string;
    shortDescription: string;
    difficulty: string;
    category: { name: string };
  };
  certificate?: { id: string; certificateNumber: string } | null;
}

export default function LearnerOverviewPage() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['my-enrollments'],
    queryFn: () => apiFetch<{ enrollments: EnrollmentItem[] }>('/enrollments'),
    enabled: !!user,
  });

  const { data: calData } = useQuery({
    queryKey: ['my-calendar'],
    queryFn: () =>
      apiFetch<{ events: Array<{ id: string; title: string; startsAt: string; course?: { title: string } | null }> }>(
        '/calendar'
      ),
    enabled: !!user,
  });

  const enrollments = data?.enrollments ?? [];
  const completedCount = enrollments.filter((e) => e.status === 'COMPLETED').length;
  const certCount = enrollments.filter((e) => e.certificate).length;

  return (
    <PortalShell
      portalTitle="Learner Portal"
      sections={learnerSections}
      breadcrumbs={[{ label: 'Learner' }, { label: 'Overview' }]}
    >
      {/* Welcome Banner */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-teal-200/70 bg-gradient-to-r from-[#F0FDFA] via-white to-[#F5F3FF] p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
            Welcome back, {user?.fullName ?? 'Learner'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Continue your active courses, complete assessments, and track your certificates.
          </p>
        </div>
        <Link
          href="/courses"
          className="inline-flex items-center justify-center rounded-xl bg-[#0D9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E]"
        >
          Explore Courses
        </Link>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </div>
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load your learning overview.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="Enrolled Courses" value={enrollments.length} icon={<BookOpen className="h-5 w-5" />} tone="mint" />
            <StatCard label="Completed Courses" value={completedCount} icon={<CheckCircle2 className="h-5 w-5" />} tone="peach" />
            <StatCard label="Certificates Earned" value={certCount} icon={<Award className="h-5 w-5" />} tone="lavender" />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-zinc-900">Continue Learning</h2>
                <Link href="/learner/courses" className="text-xs font-semibold text-[#0D9488] hover:underline">
                  View all →
                </Link>
              </div>
              {enrollments.length === 0 ? (
                <EmptyState
                  title="You have not enrolled in any courses yet"
                  description="Browse our course catalog to start your learning journey."
                  action={
                    <Link href="/courses" className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white">
                      Explore Courses
                    </Link>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {enrollments.slice(0, 4).map((enr) => {
                    const pct = Number(enr.progressPercentage);
                    return (
                      <div key={enr.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#0D9488]">{enr.course.category.name}</span>
                            <StatusBadge status={enr.status} />
                          </div>
                          <h3 className="mt-2.5 text-base font-bold text-zinc-900">{enr.course.title}</h3>
                          <p className="mt-1 line-clamp-2 text-xs text-slate-600">{enr.course.shortDescription}</p>
                        </div>
                        <div className="mt-4 space-y-3">
                          <ProgressBar value={pct} showLabel />
                          <Link
                            href={`/learn/${enr.course.id}`}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                          >
                            <PlayCircle className="h-4 w-4" />
                            {enr.status === 'COMPLETED' ? 'Review Course' : pct > 0 ? 'Continue Learning' : 'Start Learning'}
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 h-fit">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900">
                  <Calendar className="h-4 w-4 text-[#0D9488]" />
                  Upcoming Deadlines
                </h2>
                <Link href="/learner/calendar" className="text-xs font-semibold text-[#0D9488] hover:underline">
                  Calendar
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {(calData?.events ?? []).length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">No upcoming deadlines.</p>
                ) : (
                  calData!.events.slice(0, 4).map((ev) => (
                    <div key={ev.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                      <p className="font-semibold text-zinc-900">{ev.title}</p>
                      <p className="mt-1 text-slate-500">{formatDateTimeIST(ev.startsAt)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
