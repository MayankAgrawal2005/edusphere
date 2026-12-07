'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, Clock, PlayCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { CourseFallbackThumbnail } from '@/components/illustrations';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

interface CompletionSummary {
  lessonCompletion: { completed: number; total: number; mandatoryCompleted: number; mandatoryTotal: number; percentage: number };
  assessmentCompletion: { passed: number; totalMandatory: number; pending: number; failed: number };
  assignmentCompletion: { passed: number; totalMandatory: number; awaitingEvaluation: number; failed: number; pendingSubmission: number };
  academicStatus: string;
  academicStatusLabel: string;
  certificateEligible: boolean;
  certificateStatus: string;
  reasons: string[];
}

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
  completionSummary?: CompletionSummary;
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
        description="Track lesson progress, assessment passes, assignment evaluations, and certificate eligibility."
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
            const summary = enr.completionSummary;
            const lessonPct = summary?.lessonCompletion.percentage ?? Number(enr.progressPercentage);
            const academicLabel = summary?.academicStatusLabel ?? (enr.status === 'COMPLETED' ? 'Completed' : 'In Progress');
            return (
              <div key={enr.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                {enr.course.thumbnailUrl ? (
                  <img src={enr.course.thumbnailUrl} alt={enr.course.title} className="h-40 w-full object-cover" />
                ) : (
                  <CourseFallbackThumbnail category={enr.course.category.name} title={enr.course.title} className="h-40 w-full" />
                )}
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0D9488]">{enr.course.category.name}</span>
                      <StatusBadge status={summary?.academicStatus ?? enr.status} />
                    </div>
                    <h2 className="mt-2.5 text-base font-bold text-zinc-900">{enr.course.title}</h2>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">{enr.course.shortDescription}</p>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                        <span className="font-medium">Lesson Progress</span>
                        <span className="font-semibold text-zinc-900">
                          {summary
                            ? `${summary.lessonCompletion.completed}/${summary.lessonCompletion.total} (${lessonPct}%)`
                            : `${lessonPct}%`}
                        </span>
                      </div>
                      <ProgressBar value={lessonPct} />
                    </div>

                    {summary && (
                      <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Assessments</span>
                          <span className="font-semibold text-zinc-900">
                            {summary.assessmentCompletion.passed}/{summary.assessmentCompletion.totalMandatory} Passed
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Assignments</span>
                          <span className="font-semibold text-zinc-900">
                            {summary.assignmentCompletion.passed}/{summary.assignmentCompletion.totalMandatory} Passed
                          </span>
                        </div>
                        <div className="flex items-center justify-between border-t border-slate-200 pt-1.5">
                          <span className="text-slate-500">Academic Status</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-zinc-900">
                            {summary.academicStatus === 'COMPLETED' ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Clock className="h-3.5 w-3.5 text-amber-600" />
                            )}
                            {academicLabel}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <Link
                        href={`/learn/${enr.course.id}`}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0D9488] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                      >
                        <PlayCircle className="h-4 w-4" />
                        {summary?.academicStatus === 'COMPLETED' ? 'Review Course' : 'Continue Learning'}
                      </Link>
                      {(enr.certificate || summary?.certificateEligible) && (
                        <Link
                          href="/learner/certificates"
                          className="inline-flex items-center justify-center rounded-xl border border-teal-200 bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E]"
                          title="View or Claim Certificate"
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
