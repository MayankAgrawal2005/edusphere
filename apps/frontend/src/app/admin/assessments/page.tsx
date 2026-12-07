'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AdminAssessmentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-assessments'],
    queryFn: () =>
      apiFetch<{
        assessments: Array<{
          id: string;
          title: string;
          timeLimitMinutes: number;
          maxAttempts: number;
          passingPercentage: string;
          course: { title: string };
          versions: Array<{ versionNumber: number; _count: { attempts: number; questions: number } }>;
        }>;
      }>('/admin/assessments'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Assessment Reports' }]}
    >
      <PageHeader title="Assessment Reports" description="Overview of published assessments, versions, and attempt counts." />
      {isLoading ? (
        <SkeletonTable rows={4} cols={5} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Assessment</th>
                <th className="px-5 py-3.5">Course</th>
                <th className="px-5 py-3.5">Questions</th>
                <th className="px-5 py-3.5">Pass %</th>
                <th className="px-5 py-3.5">Attempts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.assessments ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="px-5 py-3.5 font-semibold text-zinc-900">{a.title}</td>
                  <td className="px-5 py-3.5 text-slate-600">{a.course.title}</td>
                  <td className="px-5 py-3.5">{a.versions[0]?._count.questions ?? 0}</td>
                  <td className="px-5 py-3.5">{a.passingPercentage}%</td>
                  <td className="px-5 py-3.5 font-medium">{a.versions[0]?._count.attempts ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
