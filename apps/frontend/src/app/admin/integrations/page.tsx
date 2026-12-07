'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AdminIntegrationsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-integrations'],
    queryFn: () =>
      apiFetch<{
        activities: Array<{
          id: string;
          provider: string;
          operation: string;
          status: string;
          referenceId?: string | null;
          message?: string | null;
          createdAt: string;
        }>;
      }>('/admin/integrations'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Integration Activity' }]}
    >
      <PageHeader title="Integration Activity" description="Inspect Brevo email, Razorpay, Supabase Storage, and Calendar activity logs." />
      {isLoading ? (
        <SkeletonTable rows={6} cols={5} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Provider</th>
                <th className="px-5 py-3.5">Operation</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Details</th>
                <th className="px-5 py-3.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.activities ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="px-5 py-3.5 font-semibold text-zinc-900">{a.provider}</td>
                  <td className="px-5 py-3.5 font-mono text-xs">{a.operation}</td>
                  <td className="px-5 py-3.5"><StatusBadge status={a.status} /></td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">{a.message}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">{formatDateTimeIST(a.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
