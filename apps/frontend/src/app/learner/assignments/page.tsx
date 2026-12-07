'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalLayout } from '@/components/PortalLayout';
import { learnerNav } from '@/components/learner-nav';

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
  const [reEvalReason, setReEvalReason] = useState('');
  const [reEvalTargetId, setReEvalTargetId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['learner-assignments'],
    queryFn: () => apiFetch<{ assignments: AssignmentItem[] }>('/assignments'),
  });

  const submitMutation = useMutation({
    mutationFn: ({ assignmentId, textContent }: { assignmentId: string; textContent: string }) =>
      apiFetch<{ message: string }>(`/assignments/${assignmentId}/submissions`, {
        method: 'POST',
        body: JSON.stringify({ textContent, fileAssetIds: [] }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['learner-assignments'] });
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
    <PortalLayout
      portalTitle="Learner Portal"
      navItems={learnerNav}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Assignments' }]}
    >
      <h1 className="text-2xl font-bold text-slate-900">Assignments & Submissions</h1>
      <p className="mt-1 text-sm text-slate-600">Review rubrics, submit your work, and view published feedback.</p>

      <div className="mt-6 space-y-5">
        {isLoading ? (
          <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ) : (data?.assignments ?? []).length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No assignments available for your enrolled courses yet.
          </div>
        ) : (
          data!.assignments.map((a) => {
            const latest = a.submissions[0];
            return (
              <div key={a.id} className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-medium text-indigo-600">{a.course.title}</span>
                    <h2 className="mt-1 text-lg font-semibold text-slate-900">{a.title}</h2>
                    <p className="mt-1 text-sm text-slate-600">{a.description}</p>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <p>Max Marks: {a.maxMarks}</p>
                    {a.deadlineAt && <p>Due: {formatDateTimeIST(a.deadlineAt)}</p>}
                  </div>
                </div>

                {a.rubric && (
                  <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">Rubric Criteria:</p>
                    <ul className="mt-1 flex flex-wrap gap-3">
                      {a.rubric.criteria.map((c) => (
                        <li key={c.id} className="rounded border border-slate-200 bg-white px-2.5 py-1">
                          {c.title} ({c.maxMarks} marks)
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {latest ? (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-900">Submission Status: {latest.status}</span>
                      <span className="text-xs text-slate-500">{formatDateTimeIST(latest.submittedAt)}</span>
                    </div>
                    {latest.grade?.isPublished && (
                      <div className="mt-2 border-t border-slate-200 pt-2">
                        <p className="font-semibold text-emerald-700">
                          Grade: {latest.grade.totalMarks} / {latest.grade.maxMarks} ({latest.grade.percentage}%)
                        </p>
                        {latest.feedbacks[0] && (
                          <p className="mt-1 text-xs text-slate-700">Feedback: {latest.feedbacks[0].comment}</p>
                        )}
                        <button
                          type="button"
                          onClick={() => setReEvalTargetId(latest.id)}
                          className="mt-2 text-xs font-medium text-indigo-600 hover:underline"
                        >
                          Request Re-evaluation
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <textarea
                      rows={3}
                      value={notesMap[a.id] ?? ''}
                      onChange={(e) => setNotesMap((m) => ({ ...m, [a.id]: e.target.value }))}
                      placeholder="Enter your solution summary or approach notes..."
                      className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={submitMutation.isPending}
                      onClick={() =>
                        submitMutation.mutate({ assignmentId: a.id, textContent: notesMap[a.id] ?? '' })
                      }
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {submitMutation.isPending ? 'Submitting...' : 'Submit Assignment'}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {reEvalTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Request Re-evaluation</h3>
            <textarea
              rows={3}
              value={reEvalReason}
              onChange={(e) => setReEvalReason(e.target.value)}
              placeholder="Explain why you are requesting a re-evaluation..."
              className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReEvalTargetId(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reEvalMutation.isPending}
                onClick={() => reEvalMutation.mutate({ submissionId: reEvalTargetId, reason: reEvalReason })}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Submit Request
              </button>
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
