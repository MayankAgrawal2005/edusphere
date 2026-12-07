'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BarChart3, BookOpen, FileCheck2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch } from '@/lib/api';
import { PortalLayout, NavItem } from '@/components/PortalLayout';

const instructorNav: NavItem[] = [
  { label: 'Overview & Analytics', href: '/instructor', icon: <BarChart3 className="h-4 w-4" /> },
  { label: 'Review Queue', href: '/assessor', icon: <FileCheck2 className="h-4 w-4" /> },
];

export default function InstructorDashboardPage() {
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');

  const { data: coursesData } = useQuery({
    queryKey: ['instructor-courses'],
    queryFn: () =>
      apiFetch<{ courses: Array<{ id: string; title: string; status: string; _count: { enrollments: number } }> }>(
        '/courses?scope=instructor'
      ),
  });

  const activeCourseId = selectedCourseId || coursesData?.courses[0]?.id || '';

  const { data: analytics } = useQuery({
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
    <PortalLayout
      portalTitle="Instructor Portal"
      navItems={instructorNav}
      breadcrumbs={[{ label: 'Instructor' }, { label: 'Course Analytics' }]}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Instructor Analytics</h1>
          <p className="mt-1 text-sm text-slate-600">Monitor assigned courses, cohort progress, and at-risk learners.</p>
        </div>
        <select
          value={activeCourseId}
          onChange={(e) => setSelectedCourseId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium"
        >
          {(coursesData?.courses ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>

      {analytics ? (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Enrollments</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.summary.enrollment_count}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Completion Rate</p>
              <p className="mt-2 text-2xl font-bold text-emerald-600">{analytics.summary.completion_rate}%</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Avg Progress</p>
              <p className="mt-2 text-2xl font-bold text-indigo-600">{analytics.summary.average_progress}%</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Assessment Pass Rate</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.summary.pass_rate}%</p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-semibold text-slate-900">Cohort Progress Distribution</h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.cohort.progress_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="range" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-semibold text-slate-900">
                  At-Risk Learners ({analytics.atRisk.flagged_count})
                </h2>
              </div>
              <div className="mt-4 space-y-3">
                {analytics.atRisk.at_risk_learners.length === 0 ? (
                  <p className="text-sm text-slate-500">No learners currently flagged as at-risk.</p>
                ) : (
                  analytics.atRisk.at_risk_learners.map((l) => (
                    <div key={l.user_id} className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                      <p className="text-sm font-semibold text-slate-900">
                        {l.full_name} <span className="font-normal text-slate-500">({l.email})</span>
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
        </>
      ) : (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2">Select an assigned course to view real-time analytics.</p>
        </div>
      )}
    </PortalLayout>
  );
}
