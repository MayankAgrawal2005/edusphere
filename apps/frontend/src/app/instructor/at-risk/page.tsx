'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { instructorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function InstructorAtRiskPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['instructor-students-at-risk'],
    queryFn: () =>
      apiFetch<{
        students: Array<{
          enrollmentId: string;
          userId: string;
          fullName: string;
          email: string;
          courseId: string;
          courseTitle: string;
          progressPercentage: number;
          atRisk: boolean;
        }>;
      }>('/instructor/students'),
  });

  const flagged = (data?.students ?? []).filter((s) => s.atRisk);

  return (
    <PortalShell
      portalTitle="Instructor Portal"
      sections={instructorSections}
      breadcrumbs={[{ label: 'Instructor', href: '/instructor' }, { label: 'At-Risk Learners' }]}
    >
      <PageHeader title="At-Risk Learners" description="Learners with 7+ days of inactivity or failed assessment attempts." />
      {isLoading ? (
        <SkeletonTable rows={4} cols={4} />
      ) : flagged.length === 0 ? (
        <EmptyState title="No at-risk learners" description="All active learners in your assigned courses are progressing smoothly." />
      ) : (
        <div className="space-y-3">
          {flagged.map((s) => (
            <div key={s.enrollmentId} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-[#FFFBEB] p-5">
              <div>
                <p className="font-bold text-zinc-900">{s.fullName} ({s.email})</p>
                <p className="text-xs text-slate-600">{s.courseTitle} · Progress: {s.progressPercentage}%</p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status="AT_RISK" label="At Risk" />
                <Link href={`/instructor/students/${s.userId}?courseId=${s.courseId}`} className="text-xs font-semibold text-[#0D9488] hover:underline">
                  Inspect →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
