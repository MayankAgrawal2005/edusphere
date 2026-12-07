'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookCheck,
  BookOpen,
  CreditCard,
  FileCheck2,
  GraduationCap,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { formatDateTimeIST, formatPaiseToINR } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { SkeletonCard, SkeletonTable } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';

export default function AdminOverviewPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () =>
      apiFetch<{
        metrics: {
          totalLearners: number;
          activeInstructors: number;
          courseAuthors: number;
          assessors: number;
          publishedCourses: number;
          pendingReviewCourses: number;
          totalEnrollments: number;
          pendingEvaluations: number;
          issuedCertificates: number;
          verifiedPaymentsPaise: number;
          failedJobs: number;
        };
        recentAudits: Array<{
          id: string;
          action: string;
          entityType: string;
          createdAt: string;
          actor?: { fullName: string } | null;
        }>;
      }>('/admin/overview'),
  });

  const m = data?.metrics;

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin' }, { label: 'Overview' }]}
    >
      <PageHeader
        title="Platform Overview"
        description="Real-time operational metrics, governance queues, and recent platform activity."
        actions={
          <div className="flex gap-2">
            <Link
              href="/admin/courses/review"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-slate-50"
            >
              Course Review Queue ({m?.pendingReviewCourses ?? 0})
            </Link>
            <Link
              href="/admin/staff"
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
            >
              Manage Staff
            </Link>
          </div>
        }
      />

      {isLoading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
          <SkeletonTable rows={4} cols={4} />
        </div>
      ) : error || !m ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load platform overview.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="Learners" value={m.totalLearners} icon={<Users className="h-5 w-5" />} tone="mint" />
            <StatCard label="Active Instructors" value={m.activeInstructors} icon={<UserCheck className="h-5 w-5" />} tone="peach" />
            <StatCard label="Course Authors" value={m.courseAuthors} icon={<BookOpen className="h-5 w-5" />} tone="lavender" />
            <StatCard label="Assessors" value={m.assessors} icon={<ShieldCheck className="h-5 w-5" />} tone="amber" />
            <StatCard label="Published Courses" value={m.publishedCourses} icon={<BookCheck className="h-5 w-5" />} tone="mint" />
            <StatCard label="Pending Approvals" value={m.pendingReviewCourses} icon={<BookCheck className="h-5 w-5" />} tone="amber" />
            <StatCard label="Enrollments" value={m.totalEnrollments} icon={<GraduationCap className="h-5 w-5" />} tone="lavender" />
            <StatCard label="Pending Reviews" value={m.pendingEvaluations} icon={<FileCheck2 className="h-5 w-5" />} tone="peach" />
            <StatCard label="Certificates Issued" value={m.issuedCertificates} icon={<Award className="h-5 w-5" />} tone="mint" />
            <StatCard
              label="Verified Payments"
              value={m.verifiedPaymentsPaise > 0 ? formatPaiseToINR(m.verifiedPaymentsPaise) : '₹0'}
              icon={<CreditCard className="h-5 w-5" />}
              tone="neutral"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-zinc-900">Recent Audit Activity</h2>
                <Link href="/admin/audit-logs" className="text-xs font-semibold text-[#0D9488] hover:underline">
                  View all logs →
                </Link>
              </div>
              <div className="mt-4 divide-y divide-slate-100">
                {data.recentAudits.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">No recent audit logs.</p>
                ) : (
                  data.recentAudits.map((log) => (
                    <div key={log.id} className="flex items-center justify-between py-3 text-sm">
                      <div>
                        <p className="font-semibold text-zinc-900">{log.action.replace(/_/g, ' ')}</p>
                        <p className="text-xs text-slate-500">
                          {log.entityType} · {log.actor?.fullName ?? 'System'}
                        </p>
                      </div>
                      <span className="text-xs text-slate-500">{formatDateTimeIST(log.createdAt)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <h2 className="text-base font-bold text-zinc-900">Quick Actions</h2>
              <Link
                href="/admin/courses/review"
                className="block rounded-xl border border-amber-200 bg-[#FFFBEB] p-3.5 text-sm font-semibold text-zinc-900 hover:shadow-xs"
              >
                Review Pending Courses ({m.pendingReviewCourses})
              </Link>
              <Link
                href="/admin/courses/allocation"
                className="block rounded-xl border border-teal-200 bg-[#F0FDFA] p-3.5 text-sm font-semibold text-zinc-900 hover:shadow-xs"
              >
                Allocate Instructors & Assessors
              </Link>
              <Link
                href="/admin/failed-jobs"
                className="block rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm font-semibold text-zinc-900 hover:shadow-xs"
              >
                Inspect Failed Jobs ({m.failedJobs})
              </Link>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
