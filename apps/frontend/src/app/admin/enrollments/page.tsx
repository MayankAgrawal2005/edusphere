'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AdminEnrollmentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-enrollments'],
    queryFn: () =>
      apiFetch<{
        enrollments: Array<{
          id: string;
          status: string;
          progressPercentage: string;
          enrolledAt: string;
          user: { fullName: string; email: string };
          course: { title: string };
        }>;
      }>('/admin/enrollments'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Enrollments' }]}
    >
      <PageHeader title="Enrollments" description="Monitor learner course enrollments and completion progress." />
      {isLoading ? (
        <SkeletonTable rows={5} cols={5} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Learner</th>
                <th className="px-5 py-3.5">Course</th>
                <th className="px-5 py-3.5">Progress</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Enrolled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.enrollments ?? []).map((e) => (
                <tr key={e.id}>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-zinc-900">{e.user.fullName}</p>
                    <p className="text-xs text-slate-500">{e.user.email}</p>
                  </td>
                  <td className="px-5 py-3.5 font-medium">{e.course.title}</td>
                  <td className="px-5 py-3.5 w-44"><ProgressBar value={Number(e.progressPercentage)} showLabel /></td>
                  <td className="px-5 py-3.5"><StatusBadge status={e.status} /></td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">{formatDateTimeIST(e.enrolledAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
