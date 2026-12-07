'use client';

import React, { Suspense, use } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { instructorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonCard } from '@/components/ui/Skeleton';

function StudentDetailInner({ userId }: { userId: string }) {
  const searchParams = useSearchParams();
  const courseId = searchParams.get('courseId') ?? '';

  const { data, isLoading } = useQuery({
    queryKey: ['instructor-student-detail', userId, courseId],
    queryFn: () =>
      apiFetch<{
        enrollment: {
          status: string;
          progressPercentage: string;
          user: { fullName: string; email: string };
          course: { title: string };
          assessmentAttempts: Array<{
            id: string;
            attemptNumber: number;
            status: string;
            result?: { percentage: string; passed: boolean } | null;
            assessmentVersion: { assessment: { title: string } };
          }>;
          submissions: Array<{
            id: string;
            status: string;
            submittedAt: string;
            assignment: { title: string };
            grade?: { totalMarks: string; maxMarks: string; percentage: string } | null;
          }>;
          certificate?: { certificateNumber: string } | null;
        };
      }>(`/instructor/students/${userId}/courses/${courseId}`),
    enabled: !!courseId,
  });

  return (
    <PortalShell
      portalTitle="Instructor Portal"
      sections={instructorSections}
      breadcrumbs={[
        { label: 'Instructor', href: '/instructor' },
        { label: 'Students', href: '/instructor/students' },
        { label: data?.enrollment.user.fullName ?? 'Student Details' },
      ]}
    >
      <PageHeader
        title={data?.enrollment.user.fullName ?? 'Student Details'}
        description={data ? `${data.enrollment.user.email} · ${data.enrollment.course.title}` : ''}
        actions={
          <Link href="/instructor/students" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold">
            ← Back to Students
          </Link>
        }
      />

      {isLoading || !data ? (
        <SkeletonCard />
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-zinc-900">Course Progress</span>
              <StatusBadge status={data.enrollment.status} />
            </div>
            <ProgressBar value={Number(data.enrollment.progressPercentage)} showLabel />
            {data.enrollment.certificate && (
              <p className="mt-3 text-xs font-semibold text-emerald-700">
                Certificate Issued: {data.enrollment.certificate.certificateNumber}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-zinc-900">Assessment Attempts</h2>
              <div className="mt-3 space-y-2">
                {data.enrollment.assessmentAttempts.length === 0 ? (
                  <p className="text-xs text-slate-500">No assessment attempts yet.</p>
                ) : (
                  data.enrollment.assessmentAttempts.map((a) => (
                    <div key={a.id} className="flex justify-between rounded-xl bg-slate-50 p-3 text-xs">
                      <span className="font-semibold">{a.assessmentVersion.assessment.title} (#{a.attemptNumber})</span>
                      <span>{a.result ? `${a.result.percentage}%` : a.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-zinc-900">Assignment Submissions</h2>
              <div className="mt-3 space-y-2">
                {data.enrollment.submissions.length === 0 ? (
                  <p className="text-xs text-slate-500">No assignment submissions yet.</p>
                ) : (
                  data.enrollment.submissions.map((s) => (
                    <div key={s.id} className="flex justify-between rounded-xl bg-slate-50 p-3 text-xs">
                      <div>
                        <p className="font-semibold">{s.assignment.title}</p>
                        <p className="text-slate-500">{formatDateTimeIST(s.submittedAt)}</p>
                      </div>
                      <span>{s.grade ? `${s.grade.totalMarks}/${s.grade.maxMarks}` : s.status}</span>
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

export default function InstructorStudentDetailPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = use(params);
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-slate-500">Loading...</div>}>
      <StudentDetailInner userId={userId} />
    </Suspense>
  );
}
