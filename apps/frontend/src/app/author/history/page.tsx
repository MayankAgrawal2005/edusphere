'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AuthorHistoryPage() {
  const [courseId, setCourseId] = useState('');
  const { data: coursesData } = useQuery({
    queryKey: ['author-courses'],
    queryFn: () => apiFetch<{ courses: Array<{ id: string; title: string }> }>('/courses?scope=author'),
  });
  const activeCourseId = courseId || coursesData?.courses[0]?.id || '';

  const { data, isLoading } = useQuery({
    queryKey: ['author-course-history', activeCourseId],
    queryFn: () =>
      apiFetch<{
        history: Array<{
          id: string;
          action: string;
          fromStatus?: string | null;
          toStatus?: string | null;
          createdAt: string;
          actor: { fullName: string };
        }>;
      }>(`/courses/${activeCourseId}/history`),
    enabled: !!activeCourseId,
  });

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'Change History' }]}
    >
      <PageHeader
        title="Course Change History"
        description="Audit trail of drafts, updates, and publishing state transitions."
        actions={
          <select
            value={activeCourseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold"
          >
            {(coursesData?.courses ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        }
      />

      {isLoading ? (
        <SkeletonTable rows={4} cols={4} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Action</th>
                <th className="px-5 py-3.5">Transition</th>
                <th className="px-5 py-3.5">Actor</th>
                <th className="px-5 py-3.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.history ?? []).map((h) => (
                <tr key={h.id}>
                  <td className="px-5 py-3.5 font-semibold text-zinc-900">{h.action}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">
                    {h.fromStatus && h.toStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus ?? '—'}
                  </td>
                  <td className="px-5 py-3.5 text-xs">{h.actor.fullName}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">{formatDateTimeIST(h.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
