'use client';

import React, { use } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';

export default function AdminLearnerDetailPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = use(params);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-learner-detail', userId],
    queryFn: () =>
      apiFetch<{
        learner: {
          id: string;
          fullName: string;
          email: string;
          isActive: boolean;
          createdAt: string;
          enrollments: Array<{
            id: string;
            status: string;
            progressPercentage: string;
            enrolledAt: string;
            course: { title: string };
          }>;
          certificates: Array<{ id: string; certificateNumber: string; issuedAt: string; course: { title: string } }>;
        };
      }>(`/admin/learners/${userId}`),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[
        { label: 'Admin', href: '/admin' },
        { label: 'Learners', href: '/admin/learners' },
        { label: data?.learner.fullName ?? 'Details' },
      ]}
    >
      <PageHeader
        title={data?.learner.fullName ?? 'Learner Profile'}
        description={data?.learner.email}
        actions={
          <Link href="/admin/learners" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold">
            ← Back to Learners
          </Link>
        }
      />

      {isLoading ? (
        <SkeletonCard />
      ) : error || !data ? (
        <ErrorState message={error instanceof Error ? error.message : 'Unable to load learner.'} onRetry={() => void refetch()} />
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-zinc-900">Enrollments</h2>
            <div className="mt-4 space-y-3">
              {data.learner.enrollments.map((e) => (
                <div key={e.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-zinc-900">{e.course.title}</p>
                    <StatusBadge status={e.status} />
                  </div>
                  <div className="mt-3">
                    <ProgressBar value={Number(e.progressPercentage)} showLabel />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Enrolled: {formatDateTimeIST(e.enrolledAt)}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-zinc-900">Certificates</h2>
            {data.learner.certificates.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No certificates issued yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {data.learner.certificates.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm">
                    <span className="font-semibold">{c.course.title}</span>
                    <span className="font-mono text-xs text-[#0D9488]">{c.certificateNumber}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </PortalShell>
  );
}
