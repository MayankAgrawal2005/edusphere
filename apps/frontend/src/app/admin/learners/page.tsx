'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { SearchInput } from '@/components/ui/SearchInput';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface LearnerItem {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  createdAt: string;
  enrollments: Array<{ id: string; status: string }>;
  _count: { certificates: number };
}

export default function AdminLearnersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [toggleTarget, setToggleTarget] = useState<LearnerItem | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-learners', search, status],
    queryFn: () =>
      apiFetch<{ learners: LearnerItem[] }>(
        `/admin/learners?${new URLSearchParams({
          ...(search ? { search } : {}),
          ...(status ? { status } : {}),
        }).toString()}`
      ),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      apiFetch<{ message: string }>(`/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: (res, vars) => {
      queryClient.setQueryData<{ learners: LearnerItem[] }>(
        ['admin-learners', search, status],
        (prev) =>
          prev
            ? {
                learners: prev.learners.map((l) =>
                  l.id === vars.userId ? { ...l, isActive: vars.isActive } : l
                ),
              }
            : prev
      );
      toast.success(res.message);
      setToggleTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-learners'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Update failed.'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Learners' }]}
    >
      <PageHeader
        title="Learner Management"
        description="Search learners, inspect enrollments and certificates, and manage account status."
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <SearchInput value={search} onChange={setSearch} placeholder="Search learners by name or email..." className="flex-1" />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {isLoading ? (
        <SkeletonTable rows={5} cols={6} />
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load learners.'}
          onRetry={() => void refetch()}
        />
      ) : (data?.learners ?? []).length === 0 ? (
        <EmptyState title="No learners found" description="No learner accounts match your current search or filter." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Learner</th>
                <th className="px-5 py-3.5">Enrolled</th>
                <th className="px-5 py-3.5">Completed</th>
                <th className="px-5 py-3.5">Certificates</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Joined</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data!.learners.map((l) => {
                const completed = l.enrollments.filter((e) => e.status === 'COMPLETED').length;
                return (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <Link href={`/admin/learners/${l.id}`} className="font-semibold text-[#0D9488] hover:underline">
                        {l.fullName}
                      </Link>
                      <p className="text-xs text-slate-500">{l.email}</p>
                    </td>
                    <td className="px-5 py-4 font-medium">{l.enrollments.length}</td>
                    <td className="px-5 py-4 font-medium">{completed}</td>
                    <td className="px-5 py-4 font-medium">{l._count.certificates}</td>
                    <td className="px-5 py-4">
                      <StatusBadge status={l.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500">{formatDateTimeIST(l.createdAt)}</td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setToggleTarget(l)}
                        className="text-xs font-semibold text-slate-700 hover:text-[#0D9488]"
                      >
                        {l.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={!!toggleTarget}
        title={toggleTarget?.isActive ? 'Deactivate learner account?' : 'Activate learner account?'}
        description={
          toggleTarget?.isActive
            ? `${toggleTarget.fullName} will not be able to sign in until reactivated.`
            : `${toggleTarget?.fullName} will regain access to their courses.`
        }
        variant={toggleTarget?.isActive ? 'danger' : 'primary'}
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
        loading={toggleMutation.isPending}
        onCancel={() => setToggleTarget(null)}
        onConfirm={() =>
          toggleTarget &&
          toggleMutation.mutate({ userId: toggleTarget.id, isActive: !toggleTarget.isActive })
        }
      />
    </PortalShell>
  );
}
