'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, GraduationCap, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { instructorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { SkeletonCard, SkeletonChart } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function InstructorOverviewPage() {
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');

  const { data: coursesData } = useQuery({
    queryKey: ['instructor-courses'],
    queryFn: () =>
      apiFetch<{ courses: Array<{ id: string; title: string; status: string; _count: { enrollments: number } }> }>(
        '/courses?scope=instructor'
      ),
  });

  const activeCourseId = selectedCourseId || coursesData?.courses[0]?.id || '';

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['course-analytics', activeCourseId],
    queryFn: () =>
      apiFetch<{
        summary: {
          enrollment_count: number;
          completion_rate: number;
          average_progress: number;
          pass_rate: number;
        };
        cohort: { progress_distribution: Array<{ range: string; count: number }> };
        atRisk: {
          flagged_count: number;
          at_risk_learners: Array<{ user_id: string; full_name: string; email: string; reasons: string[] }>;
        };
      }>(`/analytics/courses/${activeCourseId}`),
    enabled: !!activeCourseId,
  });

  return (
    <PortalShell
      portalTitle="Instructor Portal"
      sections={instructorSections}
      breadcrumbs={[{ label: 'Instructor' }, { label: 'Overview' }]}
    >
      <PageHeader
        title="Instructor Overview"
        description="Monitor assigned courses, cohort progress, and at-risk learners."
        actions={
          <div className="flex items-center gap-2">
            <select
              value={activeCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold"
            >
              {(coursesData?.courses ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            <Link
              href="/instructor/students"
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
            >
              View All Students
            </Link>
          </div>
        }
      />

      {!activeCourseId ? (
        <EmptyState
          title="No courses assigned yet"
          description="Ask an administrator to assign you to a course to view learner analytics."
        />
      ) : isLoading || !analytics ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => <SkeletonCard key={i} />)}
          </div>
          <SkeletonChart />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Enrollments" value={analytics.summary.enrollment_count} icon={<Users className="h-5 w-5" />} tone="mint" />
            <StatCard label="Completion Rate" value={`${analytics.summary.completion_rate}%`} icon={<CheckCircle2 className="h-5 w-5" />} tone="peach" />
            <StatCard label="Average Progress" value={`${analytics.summary.average_progress}%`} icon={<GraduationCap className="h-5 w-5" />} tone="lavender" />
            <StatCard label="At-Risk Learners" value={analytics.atRisk.flagged_count} icon={<AlertTriangle className="h-5 w-5" />} tone="amber" />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-zinc-900">Cohort Progress Distribution</h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.cohort.progress_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="range" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0D9488" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  At-Risk Learners ({analytics.atRisk.flagged_count})
                </h2>
                <Link href="/instructor/at-risk" className="text-xs font-semibold text-[#0D9488] hover:underline">
                  View details →
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {analytics.atRisk.at_risk_learners.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">No learners currently flagged as at-risk.</p>
                ) : (
                  analytics.atRisk.at_risk_learners.map((l) => (
                    <div key={l.user_id} className="rounded-xl border border-amber-200 bg-[#FFFBEB] p-3.5">
                      <p className="text-sm font-bold text-zinc-900">
                        {l.full_name} <span className="font-normal text-slate-600">({l.email})</span>
                      </p>
                      <ul className="mt-1 list-disc pl-5 text-xs text-slate-700">
                        {l.reasons.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
