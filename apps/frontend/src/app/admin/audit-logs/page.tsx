'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AdminAuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () =>
      apiFetch<{
        logs: Array<{
          id: string;
          action: string;
          entityType: string;
          entityId?: string | null;
          createdAt: string;
          actor?: { fullName: string; email: string } | null;
        }>;
      }>('/admin/audit-logs'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Audit Logs' }]}
    >
      <PageHeader title="Audit Logs" description="Sanitized security and governance audit trail." />
      {isLoading ? (
        <SkeletonTable rows={6} cols={4} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Action</th>
                <th className="px-5 py-3.5">Entity</th>
                <th className="px-5 py-3.5">Actor</th>
                <th className="px-5 py-3.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.logs ?? []).map((l) => (
                <tr key={l.id}>
                  <td className="px-5 py-3.5 font-semibold text-zinc-900">{l.action}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">{l.entityType}</td>
                  <td className="px-5 py-3.5 text-xs">{l.actor ? `${l.actor.fullName} (${l.actor.email})` : 'System'}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">{formatDateTimeIST(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
