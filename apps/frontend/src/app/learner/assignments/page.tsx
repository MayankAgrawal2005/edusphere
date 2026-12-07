'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { FileUploader } from '@/components/ui/FileUploader';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';

interface AssignmentItem {
  id: string;
  title: string;
  description: string;
  instructions: string;
  maxMarks: string;
  deadlineAt?: string | null;
  course: { id: string; title: string };
  rubric?: { criteria: Array<{ id: string; title: string; maxMarks: string }> } | null;
  submissions: Array<{
    id: string;
    status: string;
    textContent?: string | null;
    submittedAt: string;
    grade?: { totalMarks: string; maxMarks: string; percentage: string; passed: boolean; isPublished: boolean } | null;
    feedbacks: Array<{ id: string; comment: string }>;
  }>;
}

export default function LearnerAssignmentsPage() {
  const queryClient = useQueryClient();
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [assetIdsMap, setAssetIdsMap] = useState<Record<string, string[]>>({});
  const [reEvalReason, setReEvalReason] = useState('');
  const [reEvalTargetId, setReEvalTargetId] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['learner-assignments'],
    queryFn: () => apiFetch<{ assignments: AssignmentItem[] }>('/assignments'),
  });

  const submitMutation = useMutation({
    mutationFn: ({
      assignmentId,
      textContent,
      fileAssetIds,
    }: {
      assignmentId: string;
      textContent: string;
      fileAssetIds: string[];
    }) =>
      apiFetch<{ message: string }>(`/assignments/${assignmentId}/submissions`, {
        method: 'POST',
        body: JSON.stringify({ textContent, fileAssetIds }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['learner-assignments'] });
      void queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
      void queryClient.invalidateQueries({ queryKey: ['assessor-queue'] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to submit assignment.');
    },
  });

  const reEvalMutation = useMutation({
    mutationFn: ({ submissionId, reason }: { submissionId: string; reason: string }) =>
      apiFetch<{ message: string }>('/re-evaluations', {
        method: 'POST',
        body: JSON.stringify({ submissionId, reason }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setReEvalTargetId(null);
      setReEvalReason('');
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to request re-evaluation.');
    },
  });

  return (
    <PortalShell
      portalTitle="Learner Portal"
      sections={learnerSections}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Assignments' }]}
    >
      <PageHeader
        title="Assignments & Submissions"
        description="Review rubric criteria, attach supporting files, submit your work, and track evaluations."
      />

      {isLoading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load assignments.'}
          onRetry={() => void refetch()}
        />
      ) : (data?.assignments ?? []).length === 0 ? (
        <EmptyState
          title="No assignments are available for your enrolled courses yet"
          description="Enroll in a course with practical assignments to view and submit your work here."
          action={
            <Link href="/courses" className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white">
              Explore Courses
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {data!.assignments.map((a) => {
            const latest = a.submissions[0];
            return (
              <div key={a.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-[#0D9488]">{a.course.title}</span>
                    <h2 className="mt-1 text-lg font-bold text-zinc-900">{a.title}</h2>
                    <p className="mt-1 text-sm text-slate-600">{a.description}</p>
                    <p className="mt-2 text-xs text-slate-500">Instructions: {a.instructions}</p>
                  </div>
                  <div className="text-right text-xs text-slate-500 space-y-1">
                    <p className="font-semibold text-zinc-900">Max Marks: {a.maxMarks}</p>
                    {a.deadlineAt && <p>Due: {formatDateTimeIST(a.deadlineAt)}</p>}
                    {latest && <StatusBadge status={latest.status} />}
                  </div>
                </div>

                {a.rubric && (
                  <div className="mt-4 rounded-xl bg-[#F0FDFA] border border-teal-100 p-3.5 text-xs text-slate-700">
                    <p className="font-bold text-[#0F766E]">Rubric Criteria</p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {a.rubric.criteria.map((c) => (
                        <li key={c.id} className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 font-medium">
                          {c.title} ({c.maxMarks} marks)
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {latest ? (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-900">Submitted Work</span>
                      <span className="text-xs text-slate-500">{formatDateTimeIST(latest.submittedAt)}</span>
                    </div>
                    {latest.textContent && (
                      <p className="mt-2 text-xs text-slate-700">{latest.textContent}</p>
                    )}
                    {latest.grade?.isPublished && (
                      <div className="mt-3 border-t border-slate-200 pt-3">
                        <p className="font-bold text-emerald-700">
                          Published Grade: {latest.grade.totalMarks} / {latest.grade.maxMarks} ({latest.grade.percentage}%)
                        </p>
                        {latest.feedbacks[0] && (
                          <p className="mt-1 text-xs text-slate-700">Feedback: {latest.feedbacks[0].comment}</p>
                        )}
                        <button
                          type="button"
                          onClick={() => setReEvalTargetId(latest.id)}
                          className="mt-2 text-xs font-semibold text-[#0D9488] hover:underline"
                        >
                          Request Re-evaluation
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                    <textarea
                      rows={3}
                      value={notesMap[a.id] ?? ''}
                      onChange={(e) => setNotesMap((m) => ({ ...m, [a.id]: e.target.value }))}
                      placeholder="Enter your solution summary, approach notes, or repository explanation..."
                      className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-[#0D9488] focus:outline-none"
                    />
                    <FileUploader
                      purpose="assignment"
                      onUploaded={(asset) =>
                        setAssetIdsMap((m) => ({
                          ...m,
                          [a.id]: [...(m[a.id] ?? []), asset.id],
                        }))
                      }
                    />
                    <LoadingButton
                      type="button"
                      loading={submitMutation.isPending}
                      loadingText="Uploading Assignment..."
                      onClick={() =>
                        submitMutation.mutate({
                          assignmentId: a.id,
                          textContent: notesMap[a.id] ?? '',
                          fileAssetIds: assetIdsMap[a.id] ?? [],
                        })
                      }
                    >
                      Submit Assignment
                    </LoadingButton>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {reEvalTargetId && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/45 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-zinc-900">Request Re-evaluation</h3>
            <textarea
              rows={3}
              value={reEvalReason}
              onChange={(e) => setReEvalReason(e.target.value)}
              placeholder="Explain why you are requesting a re-evaluation..."
              className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-[#0D9488] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReEvalTargetId(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <LoadingButton
                type="button"
                size="sm"
                loading={reEvalMutation.isPending}
                loadingText="Submitting..."
                onClick={() => reEvalMutation.mutate({ submissionId: reEvalTargetId, reason: reEvalReason })}
              >
                Submit Request
              </LoadingButton>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
