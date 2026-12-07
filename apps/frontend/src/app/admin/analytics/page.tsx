'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { SkeletonChart } from '@/components/ui/Skeleton';
import { Award, CheckCircle2, GraduationCap, Users } from 'lucide-react';

export default function AdminAnalyticsPage() {
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const { data: coursesData } = useQuery({
    queryKey: ['admin-analytics-courses'],
    queryFn: () => apiFetch<{ courses: Array<{ id: string; title: string }> }>('/courses?scope=admin'),
  });

  const activeCourseId = selectedCourseId || coursesData?.courses[0]?.id || '';

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['admin-course-analytics', activeCourseId],
    queryFn: () =>
      apiFetch<{
        summary: {
          enrollment_count: number;
          completion_rate: number;
          average_progress: number;
          pass_rate: number;
        };
        cohort: { progress_distribution: Array<{ range: string; count: number }> };
      }>(`/analytics/courses/${activeCourseId}`),
    enabled: !!activeCourseId,
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Learning Analytics' }]}
    >
      <PageHeader
        title="Learning Analytics"
        description="Python-computed completion, assessment pass rates, and cohort distributions."
        actions={
          <select
            value={activeCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold"
          >
            {(coursesData?.courses ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        }
      />

      {isLoading || !analytics ? (
        <SkeletonChart />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <StatCard label="Enrollments" value={analytics.summary.enrollment_count} icon={<Users className="h-5 w-5" />} tone="mint" />
            <StatCard label="Completion Rate" value={`${analytics.summary.completion_rate}%`} icon={<CheckCircle2 className="h-5 w-5" />} tone="peach" />
            <StatCard label="Avg Progress" value={`${analytics.summary.average_progress}%`} icon={<GraduationCap className="h-5 w-5" />} tone="lavender" />
            <StatCard label="Pass Rate" value={`${analytics.summary.pass_rate}%`} icon={<Award className="h-5 w-5" />} tone="amber" />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-zinc-900">Cohort Progress Distribution</h2>
            <div className="mt-4 h-72">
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
        </div>
      )}
    </PortalShell>
  );
}
