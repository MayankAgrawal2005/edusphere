'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST, formatPaiseToINR } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function LearnerPaymentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['my-payments'],
    queryFn: () =>
      apiFetch<{
        orders: Array<{
          id: string;
          providerOrderId: string;
          amountPaise: number;
          status: string;
          createdAt: string;
          course: { title: string };
        }>;
      }>('/payments'),
  });

  return (
    <PortalShell
      portalTitle="Learner Portal"
      sections={learnerSections}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Payment History' }]}
    >
      <PageHeader title="Payment History" description="Track your Razorpay course orders and verification status." />
      {isLoading ? (
        <SkeletonTable rows={4} cols={5} />
      ) : (data?.orders ?? []).length === 0 ? (
        <EmptyState title="No payment transactions yet" description="Orders for paid courses will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Course</th>
                <th className="px-5 py-3.5">Order ID</th>
                <th className="px-5 py-3.5">Amount</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data!.orders.map((o) => (
                <tr key={o.id}>
                  <td className="px-5 py-3.5 font-semibold text-zinc-900">{o.course.title}</td>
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
