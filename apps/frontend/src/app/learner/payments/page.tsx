'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST, formatPaiseToINR } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalLayout } from '@/components/PortalLayout';
import { learnerNav } from '@/components/learner-nav';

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
    <PortalLayout
      portalTitle="Learner Portal"
      navItems={learnerNav}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Payments' }]}
    >
      <h1 className="text-2xl font-bold text-slate-900">Payment History</h1>
      <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading payment history...</div>
        ) : (data?.orders ?? []).length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No course payment transactions yet.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data!.orders.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{o.course.title}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{o.providerOrderId}</td>
                  <td className="px-4 py-3 font-medium">{formatPaiseToINR(o.amountPaise)}</td>
                  <td className="px-4 py-3">{o.status}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDateTimeIST(o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </PortalLayout>
  );
}
