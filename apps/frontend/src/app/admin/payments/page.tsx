'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST, formatPaiseToINR } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AdminPaymentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-payments'],
    queryFn: () =>
      apiFetch<{
        orders: Array<{
          id: string;
          providerOrderId: string;
          amountPaise: number;
          status: string;
          createdAt: string;
          user: { fullName: string; email: string };
          course: { title: string };
        }>;
      }>('/admin/payments'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Payments' }]}
    >
      <PageHeader title="Payment Transactions" description="Monitor Razorpay Test Mode orders and verified captures." />
      {isLoading ? (
        <SkeletonTable rows={5} cols={5} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Learner</th>
                <th className="px-5 py-3.5">Course</th>
                <th className="px-5 py-3.5">Order ID</th>
                <th className="px-5 py-3.5">Amount</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.orders ?? []).map((o) => (
                <tr key={o.id}>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-zinc-900">{o.user.fullName}</p>
                    <p className="text-xs text-slate-500">{o.user.email}</p>
                  </td>
                  <td className="px-5 py-3.5">{o.course.title}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-500">{o.providerOrderId}</td>
                  <td className="px-5 py-3.5 font-semibold">{formatPaiseToINR(o.amountPaise)}</td>
                  <td className="px-5 py-3.5"><StatusBadge status={o.status} /></td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">{formatDateTimeIST(o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
