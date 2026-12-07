'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { assessorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function AssessorPendingPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['assessor-queue'],
    queryFn: () =>
      apiFetch<{
        submissions: Array<{
          id: string;
          status: string;
          submittedAt: string;
          user: { fullName: string; email: string };
          assignment: { title: string; course: { title: string } };
          grade?: { isPublished: boolean } | null;
        }>;
      }>('/submissions/queue'),
  });

  const pending = (data?.submissions ?? []).filter((s) => !s.grade?.isPublished);

  return (
    <PortalShell
      portalTitle="Assessor Portal"
      sections={assessorSections}
      breadcrumbs={[{ label: 'Assessor', href: '/assessor' }, { label: 'Pending Submissions' }]}
    >
      <PageHeader title="Pending Submissions" description="Submissions awaiting rubric evaluation or final publication." />
      {isLoading ? (
        <SkeletonTable rows={4} cols={5} />
      ) : pending.length === 0 ? (
        <EmptyState title="No submissions are awaiting your review" description="New learner submissions will appear in this queue automatically." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Learner</th>
                <th className="px-5 py-3.5">Assignment & Course</th>
                <th className="px-5 py-3.5">Submitted</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pending.map((s) => (
                <tr key={s.id}>
                  <td className="px-5 py-4">
                    <p className="font-semibold text-zinc-900">{s.user.fullName}</p>
                    <p className="text-xs text-slate-500">{s.user.email}</p>
                  </td>
                  <td className="px-5 py-4">
                    <p className="font-semibold text-zinc-900">{s.assignment.title}</p>
                    <p className="text-xs text-slate-500">{s.assignment.course.title}</p>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-500">{formatDateTimeIST(s.submittedAt)}</td>
                  <td className="px-5 py-4"><StatusBadge status={s.status} /></td>
                  <td className="px-5 py-4 text-right">
                    <Link
                      href={`/assessor/review/${s.id}`}
                      className="rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                    >
                      Grade Submission →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
