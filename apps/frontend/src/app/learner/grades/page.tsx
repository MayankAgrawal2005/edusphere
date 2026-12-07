'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function LearnerGradesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['learner-assignments'],
    queryFn: () =>
      apiFetch<{
        assignments: Array<{
          id: string;
          title: string;
          course: { title: string };
          submissions: Array<{
            id: string;
            grade?: { totalMarks: string; maxMarks: string; percentage: string; passed: boolean; isPublished: boolean } | null;
            feedbacks: Array<{ id: string; comment: string }>;
          }>;
        }>;
      }>('/assignments'),
  });

  const graded = (data?.assignments ?? []).filter((a) => a.submissions[0]?.grade?.isPublished);

  return (
    <PortalShell
      portalTitle="Learner Portal"
      sections={learnerSections}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Grades & Feedback' }]}
    >
      <PageHeader title="Grades & Feedback" description="View published assignment marks, pass status, and assessor feedback." />

      {isLoading ? (
        <SkeletonCard />
      ) : graded.length === 0 ? (
        <EmptyState
          title="No published grades yet"
          description="Once an assessor publishes your assignment grade, your marks and feedback will appear here."
        />
      ) : (
        <div className="space-y-4">
          {graded.map((a) => {
            const sub = a.submissions[0];
            const g = sub.grade!;
            return (
              <div key={a.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-[#0D9488]">{a.course.title}</span>
                    <h2 className="text-lg font-bold text-zinc-900">{a.title}</h2>
                  </div>
                  <StatusBadge status={g.passed ? 'COMPLETED' : 'FAILED'} label={g.passed ? 'Passed' : 'Not Passed'} />
                </div>
                <p className="mt-3 text-base font-bold text-zinc-900">
                  Score: {g.totalMarks} / {g.maxMarks} ({g.percentage}%)
                </p>
                {sub.feedbacks[0] && (
                  <div className="mt-3 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-700">
                    <span className="font-semibold text-zinc-900">Assessor Feedback: </span>
                    {sub.feedbacks[0].comment}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PortalShell>
  );
}
