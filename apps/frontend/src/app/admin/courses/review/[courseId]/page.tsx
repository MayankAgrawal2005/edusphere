'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatPaiseToINR } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { MarkdownContent } from '@/components/ui/MarkdownContent';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';

interface ReviewDetail {
  course: {
    id: string;
    title: string;
    shortDescription: string;
    detailedDescription: string;
    difficulty: string;
    isFree: boolean;
    pricePaise: number;
    status: string;
    category: { name: string };
    author: { fullName: string; email: string };
    staffAssignments: Array<{ id: string; roleCode: string; user: { fullName: string; email: string } }>;
    topics: Array<{
      id: string;
      title: string;
      lessons: Array<{ id: string; title: string; type: string; contentMarkdown?: string | null; videoUrl?: string | null }>;
    }>;
    assessments: Array<{ id: string; title: string; versions: Array<{ questions: Array<{ id: string; prompt: string }> }> }>;
    assignments: Array<{
      id: string;
      title: string;
      maxMarks: string;
      rubric?: { criteria: Array<{ id: string; title: string; maxMarks: string }> } | null;
    }>;
  };
  readiness?: {
    readyToPublish: boolean;
    checks: Array<{
      key: string;
      label: string;
      passed: boolean;
      message: string;
      actionHref?: string;
    }>;
  };
}

export default function AdminCourseReviewDetailPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = use(params);
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const [confirmDecision, setConfirmDecision] = useState<'PUBLISH' | 'ARCHIVE' | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-course-review', courseId],
    queryFn: () => apiFetch<ReviewDetail>(`/admin/courses/${courseId}/review-detail`),
  });

  const reviewMutation = useMutation({
    mutationFn: (payload: { decision: 'PUBLISH' | 'REQUEST_CHANGES' | 'ARCHIVE'; reviewNotes?: string }) =>
      apiFetch<{ message: string }>(`/admin/courses/${courseId}/review`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setConfirmDecision(null);
      setFeedback('');
      void queryClient.invalidateQueries({ queryKey: ['admin-course-review', courseId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-review-queue'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Review action failed.'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[
        { label: 'Admin', href: '/admin' },
        { label: 'Course Review', href: '/admin/courses/review' },
        { label: data?.course.title ?? 'Inspect' },
      ]}
    >
      <PageHeader
        title={data?.course.title ?? 'Course Review'}
        description={data ? `${data.course.category.name} · Author: ${data.course.author.fullName}` : ''}
        actions={
          <Link href="/admin/courses/allocation" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold">
            Allocate Staff →
          </Link>
        }
      />

      {isLoading ? (
        <SkeletonCard />
      ) : error || !data ? (
        <ErrorState message={error instanceof Error ? error.message : 'Unable to load course.'} onRetry={() => void refetch()} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-zinc-900">Course Summary</h2>
                <StatusBadge status={data.course.status} />
              </div>
              <p className="mt-2 text-sm text-slate-600">{data.course.detailedDescription}</p>
              <p className="mt-3 text-xs font-semibold text-zinc-900">
                Fee: {data.course.isFree ? 'Free' : formatPaiseToINR(data.course.pricePaise)} · Level: {data.course.difficulty}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="text-base font-bold text-zinc-900">Curriculum & Lesson Preview</h2>
              {data.course.topics.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <p className="font-bold text-zinc-900">{t.title}</p>
                  {t.lessons.map((l) => (
                    <div key={l.id} className="rounded-lg bg-slate-50 p-3 text-xs">
                      <p className="font-semibold text-zinc-900">
                        {l.title} ({l.type})
                      </p>
                      {l.videoUrl && <p className="mt-1 text-[#0D9488]">Video: {l.videoUrl}</p>}
                      {l.contentMarkdown && (
                        <div className="mt-2 border-t border-slate-200 pt-2">
                          <MarkdownContent content={l.contentMarkdown} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <h2 className="text-base font-bold text-zinc-900">Assessments & Assignments</h2>
              {data.course.assessments.map((a) => (
                <div key={a.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                  <p className="font-semibold">{a.title}</p>
                  <p className="text-xs text-slate-500">
                    {a.versions[0]?.questions.length ?? 0} question(s)
                  </p>
                </div>
              ))}
              {data.course.assignments.map((a) => (
                <div key={a.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                  <p className="font-semibold">{a.title} (Max {a.maxMarks})</p>
                  {a.rubric && (
                    <p className="text-xs text-slate-500">
                      Rubric: {a.rubric.criteria.map((c) => `${c.title} (${c.maxMarks})`).join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            {data.readiness && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-zinc-900">Publishing Readiness Checklist</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      data.readiness.readyToPublish
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {data.readiness.readyToPublish ? 'Ready' : 'Action Needed'}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {data.readiness.checks.map((c) => (
                    <div
                      key={c.key}
                      className={`rounded-xl border p-3 text-xs ${
                        c.passed
                          ? 'border-emerald-200 bg-emerald-50/50 text-emerald-900'
                          : 'border-rose-200 bg-rose-50/60 text-rose-900'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>{c.passed ? '✓ ' : '✕ '}{c.label}</span>
                        {!c.passed && c.actionHref && (
                          <Link href={c.actionHref} className="underline text-[#0D9488]">
                            Resolve →
                          </Link>
                        )}
                      </div>
                      <p className="mt-1 opacity-85">{c.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="text-base font-bold text-zinc-900">Governance Decision</h2>
              <div className="space-y-2">
                <LoadingButton
                  type="button"
                  className="w-full"
                  disabled={data.readiness ? !data.readiness.readyToPublish : false}
                  onClick={() => setConfirmDecision('PUBLISH')}
                >
                  Approve & Publish Course
                </LoadingButton>
                <LoadingButton
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => setConfirmDecision('ARCHIVE')}
                >
                  Archive Course
                </LoadingButton>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2">
                <label className="block text-xs font-semibold text-zinc-900">
                  Request Changes (Feedback for Author)
                </label>
                <textarea
                  rows={3}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Describe required curriculum or assessment updates..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs focus:border-[#0D9488] focus:outline-none"
                />
                <LoadingButton
                  type="button"
                  variant="secondary"
                  loading={reviewMutation.isPending}
                  loadingText="Returning to Author..."
                  className="w-full"
                  onClick={() =>
                    reviewMutation.mutate({ decision: 'REQUEST_CHANGES', reviewNotes: feedback })
                  }
                >
                  Return for Changes
                </LoadingButton>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-sm font-bold text-zinc-900">Assigned Staff</h2>
              {data.course.staffAssignments.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No instructor or assessor assigned yet.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {data.course.staffAssignments.map((s) => (
                    <li key={s.id} className="flex justify-between">
                      <span className="font-semibold">{s.user.fullName}</span>
                      <span className="text-slate-500">{s.roleCode}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDecision}
        title={confirmDecision === 'PUBLISH' ? 'Publish this course?' : 'Archive this course?'}
        description={
          confirmDecision === 'PUBLISH'
            ? 'This course will become publicly visible in the EduSphere catalog and accept enrollments.'
            : 'This course will no longer accept new enrollments.'
        }
        confirmLabel={confirmDecision === 'PUBLISH' ? 'Publish Course' : 'Archive Course'}
        loading={reviewMutation.isPending}
        loadingText={confirmDecision === 'PUBLISH' ? 'Publishing Course...' : 'Archiving...'}
        onCancel={() => setConfirmDecision(null)}
        onConfirm={() => confirmDecision && reviewMutation.mutate({ decision: confirmDecision })}
      />
    </PortalShell>
  );
}
