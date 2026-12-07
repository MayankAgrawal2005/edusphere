'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AdminFailedJobsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-failed-jobs'],
    queryFn: () =>
      apiFetch<{
        jobs: Array<{
          id: string;
          jobName: string;
          errorMessage: string;
          attempts: number;
          resolvedAt?: string | null;
          createdAt: string;
        }>;
      }>('/admin/failed-jobs'),
  });

  const retryMutation = useMutation({
    mutationFn: (jobId: string) =>
      apiFetch<{ message: string }>(`/admin/failed-jobs/${jobId}/retry`, { method: 'POST' }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['admin-failed-jobs'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Retry failed.'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Failed Jobs' }]}
    >
      <PageHeader title="Failed Background Jobs" description="Recover dead-letter outbox jobs safely." />
      {isLoading ? (
        <SkeletonTable rows={4} cols={4} />
      ) : (data?.jobs ?? []).length === 0 ? (
        <EmptyState title="No failed jobs" description="All background outbox events and queues are operating normally." />
      ) : (
        <div className="space-y-3">
          {data!.jobs.map((j) => (
            <div key={j.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div>
                <p className="font-bold text-zinc-900">{j.jobName}</p>
                <p className="mt-1 text-xs text-rose-700">{j.errorMessage}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Attempts: {j.attempts} · {formatDateTimeIST(j.createdAt)}
                </p>
              </div>
              {!j.resolvedAt && (
                <LoadingButton
                  size="sm"
                  loading={retryMutation.isPending}
                  loadingText="Re-queuing..."
                  onClick={() => retryMutation.mutate(j.id)}
                >
                  Retry Job
                </LoadingButton>
              )}
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
