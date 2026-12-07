'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalLayout } from '@/components/PortalLayout';
import { learnerNav } from '@/components/learner-nav';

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
    <PortalLayout
      portalTitle="Learner Portal"
      navItems={learnerNav}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Assessments' }]}
    >
      <h1 className="text-2xl font-bold text-slate-900">My Assessment Attempts</h1>
      <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading attempts...</div>
        ) : (data?.attempts ?? []).length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No assessment attempts recorded yet.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Assessment</th>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Attempt</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data!.attempts.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <Link
                      href={`/assessments/${a.assessmentVersion.assessment.id}/attempt/${a.id}`}
                      className="text-indigo-600 hover:underline"
                    >
                      {a.assessmentVersion.assessment.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{a.assessmentVersion.assessment.course.title}</td>
                  <td className="px-4 py-3">#{a.attemptNumber}</td>
                  <td className="px-4 py-3">{a.status}</td>
                  <td className="px-4 py-3">
                    {a.result ? `${a.result.earnedMarks}/${a.result.totalMarks} (${a.result.percentage}%)` : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDateTimeIST(a.startedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </PortalLayout>
  );
}
