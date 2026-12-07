'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function LearnerAttemptsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['my-attempts'],
    queryFn: () =>
      apiFetch<{
        attempts: Array<{
          id: string;
          attemptNumber: number;
          status: string;
          startedAt: string;
          result?: { earnedMarks: string; totalMarks: string; percentage: string; passed: boolean } | null;
          assessmentVersion: {
            assessment: { id: string; title: string; course: { title: string } };
          };
        }>;
      }>('/attempts'),
  });

  return (
    <PortalShell
      portalTitle="Learner Portal"
      sections={learnerSections}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Assessments' }]}
    >
      <PageHeader title="Assessments & Attempts" description="Review your assessment attempts, scores, and pass status." />
      {isLoading ? (
        <SkeletonTable rows={4} cols={6} />
      ) : (data?.attempts ?? []).length === 0 ? (
        <EmptyState
          title="No assessment attempts recorded yet"
          description="Open an enrolled course in My Learning to start its assessments."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Assessment</th>
                <th className="px-5 py-3.5">Course</th>
                <th className="px-5 py-3.5">Attempt</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Score</th>
                <th className="px-5 py-3.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data!.attempts.map((a) => (
                <tr key={a.id}>
                  <td className="px-5 py-3.5 font-semibold">
                    <Link
                      href={`/assessments/${a.assessmentVersion.assessment.id}/attempt/${a.id}`}
                      className="text-[#0D9488] hover:underline"
                    >
                      {a.assessmentVersion.assessment.title}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{a.assessmentVersion.assessment.course.title}</td>
                  <td className="px-5 py-3.5">#{a.attemptNumber}</td>
                  <td className="px-5 py-3.5"><StatusBadge status={a.status} /></td>
                  <td className="px-5 py-3.5 font-medium">
                    {a.result ? `${a.result.earnedMarks}/${a.result.totalMarks} (${a.result.percentage}%)` : '—'}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">{formatDateTimeIST(a.startedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
