'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { instructorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { SearchInput } from '@/components/ui/SearchInput';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

interface StudentRow {
  enrollmentId: string;
  userId: string;
  fullName: string;
  email: string;
  courseId: string;
  courseTitle: string;
  enrolledAt: string;
  lastAccessedAt?: string | null;
  completedLessons: number;
  progressPercentage: number;
  status: string;
  latestAssessmentPercentage: number | null;
  latestAssignmentStatus: string;
  atRisk: boolean;
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function InstructorStudentsPage() {
  const [search, setSearch] = useState('');
  const [courseId, setCourseId] = useState('');

  const { data: coursesData } = useQuery({
    queryKey: ['instructor-courses'],
    queryFn: () => apiFetch<{ courses: Array<{ id: string; title: string }> }>('/courses?scope=instructor'),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['instructor-students', search, courseId],
    queryFn: () =>
      apiFetch<{ students: StudentRow[] }>(
        `/instructor/students?${new URLSearchParams({
          ...(search ? { search } : {}),
          ...(courseId ? { courseId } : {}),
        }).toString()}`
      ),
  });

  return (
    <PortalShell
      portalTitle="Instructor Portal"
      sections={instructorSections}
      breadcrumbs={[{ label: 'Instructor', href: '/instructor' }, { label: 'Students' }]}
    >
      <PageHeader title="Student Management" description="Track enrolled learners across your assigned courses." />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <SearchInput value={search} onChange={setSearch} placeholder="Search students by name or email..." className="flex-1" />
        <select
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm"
        >
          <option value="">All Assigned Courses</option>
          {(coursesData?.courses ?? []).map((c) => (
            <option key={c.id} value={c.id}>{c.title}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <SkeletonTable rows={5} cols={7} />
      ) : (data?.students ?? []).length === 0 ? (
        <EmptyState title="No learners have enrolled in this course yet" description="Enrolled learners will appear here once they join your assigned courses." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Student</th>
                <th className="px-5 py-3.5">Course</th>
                <th className="px-5 py-3.5">Lesson Progress</th>
                <th className="px-5 py-3.5">Assessment</th>
                <th className="px-5 py-3.5">Assignment</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data!.students.map((s) => (
                <tr key={s.enrollmentId} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-[#0D9488] border border-teal-200">
                        {getInitials(s.fullName)}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-zinc-900">{s.fullName}</p>
                        <p className="text-sm text-slate-600">{s.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-sm font-medium text-zinc-900">{s.courseTitle}</p>
                    <p className="text-xs text-slate-500">Enrolled: {formatDateTimeIST(s.enrolledAt)}</p>
                  </td>
                  <td className="px-5 py-4 w-44">
                    <p className="text-xs text-slate-500 mb-1">{s.completedLessons} lesson(s) completed</p>
                    <ProgressBar value={s.progressPercentage} showLabel />
                  </td>
                  <td className="px-5 py-4 text-sm font-semibold text-zinc-900">
                    {s.latestAssessmentPercentage !== null ? `${s.latestAssessmentPercentage}%` : '—'}
                  </td>
                  <td className="px-5 py-4">
                    <StatusBadge status={s.latestAssignmentStatus} />
                  </td>
                  <td className="px-5 py-4">
                    <StatusBadge status={s.atRisk ? 'AT_RISK' : s.status} label={s.atRisk ? 'At Risk' : s.status} />
                  </td>
                  <td className="px-5 py-4 text-right">
                    <Link
                      href={`/instructor/students/${s.userId}?courseId=${s.courseId}`}
                      className="text-xs font-semibold text-[#0D9488] hover:underline"
                    >
                      View Details →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
