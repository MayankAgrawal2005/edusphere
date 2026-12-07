'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Paperclip } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { assessorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SearchInput } from '@/components/ui/SearchInput';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function AssessorPendingPage() {
  const [search, setSearch] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['assessor-queue'],
    queryFn: () =>
      apiFetch<{
        submissions: Array<{
          id: string;
          status: string;
          submittedAt: string;
          user: { fullName: string; email: string };
          assignment: { title: string; maxMarks: string; course: { title: string } };
          attachments: Array<{ id: string }>;
          grade?: { isPublished: boolean; totalMarks: string } | null;
        }>;
      }>('/submissions/queue'),
  });

  const pending = (data?.submissions ?? [])
    .filter((s) => !s.grade?.isPublished)
    .filter((s) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        s.user.fullName.toLowerCase().includes(q) ||
        s.user.email.toLowerCase().includes(q) ||
        s.assignment.title.toLowerCase().includes(q) ||
        s.assignment.course.title.toLowerCase().includes(q)
      );
    });

  return (
    <PortalShell
      portalTitle="Assessor Portal"
      sections={assessorSections}
      breadcrumbs={[{ label: 'Assessor', href: '/assessor' }, { label: 'Pending Submissions' }]}
    >
      <PageHeader title="Pending Submissions" description="Submissions awaiting rubric evaluation or final publication." />

      <div className="mb-5 max-w-md">
        <SearchInput value={search} onChange={setSearch} placeholder="Search learner, email, or assignment..." />
      </div>

      {isLoading ? (
        <SkeletonTable rows={4} cols={6} />
      ) : pending.length === 0 ? (
        <EmptyState title="No submissions are awaiting your review" description="New learner submissions will appear in this queue automatically." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Learner</th>
                <th className="px-5 py-3.5">Course & Assignment</th>
                <th className="px-5 py-3.5">Files</th>
                <th className="px-5 py-3.5">Max Marks</th>
                <th className="px-5 py-3.5">Submitted</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pending.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-[#0D9488] border border-teal-200">
                        {getInitials(s.user.fullName)}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-zinc-900">{s.user.fullName}</p>
                        <p className="text-sm text-slate-600">{s.user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-sm font-semibold text-zinc-900">{s.assignment.title}</p>
                    <p className="text-xs text-slate-500">{s.assignment.course.title}</p>
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-700">
                    <span className="inline-flex items-center gap-1">
                      <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                      {s.attachments.length}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-sm font-semibold text-zinc-900">{s.assignment.maxMarks}</td>
                  <td className="px-5 py-4 text-xs text-slate-500">{formatDateTimeIST(s.submittedAt)}</td>
                  <td className="px-5 py-4"><StatusBadge status={s.status} /></td>
                  <td className="px-5 py-4 text-right">
                    <Link
                      href={`/assessor/review/${s.id}`}
                      className="inline-flex items-center rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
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
