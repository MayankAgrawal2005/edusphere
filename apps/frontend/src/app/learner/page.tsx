'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { PlayCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { PortalLayout } from '@/components/PortalLayout';
import { learnerNav } from '@/components/learner-nav';

interface EnrollmentItem {
  id: string;
  status: string;
  progressPercentage: string;
  course: {
    id: string;
    title: string;
    slug: string;
    shortDescription: string;
    difficulty: string;
    category: { name: string };
  };
  certificate?: { id: string; certificateNumber: string } | null;
}

export default function LearnerDashboardPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['my-enrollments'],
    queryFn: () => apiFetch<{ enrollments: EnrollmentItem[] }>('/enrollments'),
    enabled: !!user,
  });

  const enrollments = data?.enrollments ?? [];
  const completedCount = enrollments.filter((e) => e.status === 'COMPLETED').length;

  return (
    <PortalLayout
      portalTitle="Learner Portal"
      navItems={learnerNav}
      breadcrumbs={[{ label: 'Learner' }, { label: 'My Learning' }]}
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Welcome back, {user?.fullName ?? 'Learner'}</h1>
          <p className="mt-1 text-sm text-slate-600">Track your enrolled courses, assessments, and certificates.</p>
        </div>
        <Link
          href="/courses"
          className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Explore More Courses
        </Link>
      </div>

      {/* Summary Cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Enrolled Courses</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{enrollments.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Completed Courses</p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">{completedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Certificates Earned</p>
          <p className="mt-2 text-2xl font-bold text-indigo-600">
            {enrollments.filter((e) => e.certificate).length}
          </p>
        </div>
      </div>

      {/* Course Cards */}
      <div className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">My Enrolled Courses</h2>
        {isLoading ? (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ))}
          </div>
        ) : enrollments.length === 0 ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-base font-medium text-slate-900">You have not enrolled in any courses yet</p>
            <p className="mt-1 text-sm text-slate-500">Browse our catalog to start learning.</p>
            <Link
              href="/courses"
              className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
            >
              Browse Courses
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
            {enrollments.map((enr) => {
              const pct = Number(enr.progressPercentage);
              return (
                <div key={enr.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {enr.course.category.name}
                      </span>
                      <span className="text-xs font-semibold text-indigo-600">{enr.status}</span>
                    </div>
                    <h3 className="mt-3 text-lg font-semibold text-slate-900">{enr.course.title}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">{enr.course.shortDescription}</p>
                  </div>

                  <div className="mt-5">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Progress</span>
                      <span className="font-semibold">{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-4 flex items-center justify-between">
                      <Link
                        href={`/learn/${enr.course.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <PlayCircle className="h-4 w-4" />
                        {pct > 0 ? 'Resume Learning' : 'Start Learning'}
                      </Link>
                      {enr.certificate && (
                        <Link
                          href="/learner/certificates"
                          className="text-xs font-medium text-emerald-700 hover:underline"
                        >
                          View Certificate
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
