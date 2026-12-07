'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AdminAssignmentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-assignments'],
    queryFn: () =>
      apiFetch<{
        assignments: Array<{
          id: string;
          title: string;
          maxMarks: string;
          deadlineAt?: string | null;
          course: { title: string };
          _count: { submissions: number };
        }>;
      }>('/admin/assignments'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Assignment Reports' }]}
    >
      <PageHeader title="Assignment Reports" description="Monitor practical assignments and learner submission volumes." />
      {isLoading ? (
        <SkeletonTable rows={4} cols={5} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Assignment</th>
                <th className="px-5 py-3.5">Course</th>
                <th className="px-5 py-3.5">Max Marks</th>
                <th className="px-5 py-3.5">Submissions</th>
                <th className="px-5 py-3.5">Deadline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.assignments ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="px-5 py-3.5 font-semibold text-zinc-900">{a.title}</td>
                  <td className="px-5 py-3.5 text-slate-600">{a.course.title}</td>
                  <td className="px-5 py-3.5">{a.maxMarks}</td>
                  <td className="px-5 py-3.5 font-medium">{a._count.submissions}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">
                    {a.deadlineAt ? formatDateTimeIST(a.deadlineAt) : 'No deadline'}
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
