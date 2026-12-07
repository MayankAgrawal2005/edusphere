'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, FileCheck2, RefreshCw } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { assessorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonCard } from '@/components/ui/Skeleton';

interface QueueSub {
  id: string;
  status: string;
  submittedAt: string;
  user: { fullName: string; email: string };
  assignment: { title: string; course: { title: string } };
  grade?: { isPublished: boolean } | null;
}

export default function AssessorOverviewPage() {
  const { data: queueData, isLoading } = useQuery({
    queryKey: ['assessor-queue'],
    queryFn: () => apiFetch<{ submissions: QueueSub[] }>('/submissions/queue'),
  });

  const { data: reEvalData } = useQuery({
    queryKey: ['re-evaluations'],
    queryFn: () => apiFetch<{ requests: Array<{ id: string; status: string }> }>('/re-evaluations'),
  });

  const subs = queueData?.submissions ?? [];
  const pending = subs.filter((s) => !s.grade?.isPublished);
  const graded = subs.filter((s) => s.grade?.isPublished);
  const pendingReEvals = (reEvalData?.requests ?? []).filter((r) => r.status === 'PENDING').length;

  return (
    <PortalShell
      portalTitle="Assessor Portal"
      sections={assessorSections}
      breadcrumbs={[{ label: 'Assessor' }, { label: 'Overview' }]}
    >
      <PageHeader
        title="Assessor Workspace"
        description="Evaluate learner submissions with structured rubrics and resolve re-evaluations."
        actions={
          <Link
            href="/assessor/pending"
            className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
          >
            Open Pending Queue ({pending.length})
          </Link>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="Pending Review" value={pending.length} icon={<FileCheck2 className="h-5 w-5" />} tone="amber" />
            <StatCard label="Graded Submissions" value={graded.length} icon={<CheckCircle2 className="h-5 w-5" />} tone="mint" />
            <StatCard label="Re-evaluation Requests" value={pendingReEvals} icon={<RefreshCw className="h-5 w-5" />} tone="lavender" />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-zinc-900">Awaiting Your Review</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {pending.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">No submissions are awaiting your review.</p>
              ) : (
                pending.slice(0, 5).map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div>
                      <p className="font-semibold text-zinc-900">{s.assignment.title}</p>
                      <p className="text-xs text-slate-600">
                        {s.user.fullName} ({s.user.email}) · {s.assignment.course.title}
                      </p>
                      <p className="text-[11px] text-slate-400">Submitted: {formatDateTimeIST(s.submittedAt)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={s.status} />
                      <Link
                        href={`/assessor/review/${s.id}`}
                        className="rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                      >
                        Grade Submission →
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
