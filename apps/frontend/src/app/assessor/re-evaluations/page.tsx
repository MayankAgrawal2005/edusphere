'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { assessorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';

export default function AssessorReEvaluationsPage() {
  const queryClient = useQueryClient();
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [marksMap, setMarksMap] = useState<Record<string, string>>({});

  const { data, isLoading } = useQuery({
    queryKey: ['re-evaluations'],
    queryFn: () =>
      apiFetch<{
        requests: Array<{
          id: string;
          reason: string;
          status: string;
          requester: { fullName: string; email: string };
          submission?: { assignment: { title: string }; grade?: { totalMarks: string; maxMarks: string } | null } | null;
        }>;
      }>('/re-evaluations'),
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      apiFetch<{ message: string }>(`/re-evaluations/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          reviewNotes: notesMap[id] ?? '',
          ...(status === 'APPROVED' && marksMap[id] ? { newTotalMarks: Number(marksMap[id]) } : {}),
        }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['re-evaluations'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Resolution failed.'),
  });

  return (
    <PortalShell
      portalTitle="Assessor Portal"
      sections={assessorSections}
      breadcrumbs={[{ label: 'Assessor', href: '/assessor' }, { label: 'Re-evaluation Requests' }]}
    >
      <PageHeader title="Re-evaluation Requests" description="Review learner re-evaluation requests and preserve audited grading history." />
      {isLoading ? (
        <SkeletonCard />
      ) : (data?.requests ?? []).length === 0 ? (
        <EmptyState title="No re-evaluation requests" description="Learner requests for grade re-evaluation will appear here." />
      ) : (
        <div className="space-y-4">
          {data!.requests.map((r) => (
            <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-bold text-zinc-900">{r.requester.fullName} ({r.requester.email})</p>
                  {r.submission && (
                    <p className="text-xs text-slate-500">
                      {r.submission.assignment.title} · Current: {r.submission.grade?.totalMarks}/{r.submission.grade?.maxMarks}
                    </p>
                  )}
                </div>
                <StatusBadge status={r.status} />
              </div>
              <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{r.reason}</p>

              {r.status === 'PENDING' && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="number"
                      value={marksMap[r.id] ?? ''}
                      onChange={(e) => setMarksMap((m) => ({ ...m, [r.id]: e.target.value }))}
                      placeholder="New Total Marks (if approving)"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                    <input
                      value={notesMap[r.id] ?? ''}
                      onChange={(e) => setNotesMap((m) => ({ ...m, [r.id]: e.target.value }))}
                      placeholder="Decision reason (required)..."
                      className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <LoadingButton
                      size="sm"
                      loading={resolveMutation.isPending}
                      onClick={() => resolveMutation.mutate({ id: r.id, status: 'APPROVED' })}
                    >
                      Approve & Update Marks
                    </LoadingButton>
                    <LoadingButton
                      size="sm"
                      variant="outline"
                      loading={resolveMutation.isPending}
                      onClick={() => resolveMutation.mutate({ id: r.id, status: 'REJECTED' })}
                    >
                      Reject Request
                    </LoadingButton>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
