'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { assessorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function AssessorGradedPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['assessor-queue'],
    queryFn: () =>
      apiFetch<{
        submissions: Array<{
          id: string;
          submittedAt: string;
          user: { fullName: string; email: string };
          assignment: { title: string; course: { title: string } };
          grade?: { totalMarks: string; maxMarks: string; percentage: string; passed: boolean; isPublished: boolean } | null;
        }>;
      }>('/submissions/queue'),
  });

  const graded = (data?.submissions ?? []).filter((s) => s.grade?.isPublished);

  return (
    <PortalShell
      portalTitle="Assessor Portal"
      sections={assessorSections}
      breadcrumbs={[{ label: 'Assessor', href: '/assessor' }, { label: 'Graded Submissions' }]}
    >
      <PageHeader title="Graded Submissions" description="Completed evaluations with published rubric scores." />
      {isLoading ? (
        <SkeletonTable rows={4} cols={5} />
      ) : graded.length === 0 ? (
        <EmptyState title="No graded submissions yet" description="Published assignment grades will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Learner</th>
                <th className="px-5 py-3.5">Assignment</th>
                <th className="px-5 py-3.5">Score</th>
                <th className="px-5 py-3.5">Result</th>
                <th className="px-5 py-3.5">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {graded.map((s) => (
                <tr key={s.id}>
                  <td className="px-5 py-4">
                    <p className="font-semibold text-zinc-900">{s.user.fullName}</p>
                    <p className="text-xs text-slate-500">{s.user.email}</p>
                  </td>
                  <td className="px-5 py-4">
                    <p className="font-semibold text-zinc-900">{s.assignment.title}</p>
                    <p className="text-xs text-slate-500">{s.assignment.course.title}</p>
                  </td>
                  <td className="px-5 py-4 font-bold">
                    {s.grade!.totalMarks} / {s.grade!.maxMarks} ({s.grade!.percentage}%)
                  </td>
                  <td className="px-5 py-4">
                    <StatusBadge status={s.grade!.passed ? 'COMPLETED' : 'FAILED'} label={s.grade!.passed ? 'Passed' : 'Failed'} />
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-500">{formatDateTimeIST(s.submittedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
