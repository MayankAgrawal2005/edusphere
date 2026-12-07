'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FileCheck2 } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalLayout, NavItem } from '@/components/PortalLayout';

const assessorNav: NavItem[] = [
  { label: 'Grading Queue', href: '/assessor', icon: <FileCheck2 className="h-4 w-4" /> },
];

interface QueueSubmission {
  id: string;
  status: string;
  textContent?: string | null;
  user: { fullName: string; email: string };
  assignment: {
    title: string;
    course: { title: string };
    rubric?: { criteria: Array<{ id: string; title: string; maxMarks: string }> } | null;
  };
  grade?: { totalMarks: string; maxMarks: string; percentage: string; isPublished: boolean } | null;
}

export default function AssessorDashboardPage() {
  const queryClient = useQueryClient();
  const [scoresMap, setScoresMap] = useState<Record<string, Record<string, string>>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});

  const { data: queueData, isLoading } = useQuery({
    queryKey: ['assessor-queue'],
    queryFn: () => apiFetch<{ submissions: QueueSubmission[] }>('/submissions/queue'),
  });

  const { data: reEvalData } = useQuery({
    queryKey: ['re-evaluations'],
    queryFn: () =>
      apiFetch<{
        requests: Array<{
          id: string;
          reason: string;
          status: string;
          requester: { fullName: string };
        }>;
      }>('/re-evaluations'),
  });

  const gradeMutation = useMutation({
    mutationFn: ({
      submissionId,
      criteria,
      publish,
    }: {
      submissionId: string;
      criteria: Array<{ id: string }>;
      publish: boolean;
    }) =>
      apiFetch<{ message: string }>(`/grading/submissions/${submissionId}`, {
        method: 'POST',
        body: JSON.stringify({
          scores: criteria.map((c) => ({
            criterionId: c.id,
            score: Number(scoresMap[submissionId]?.[c.id] ?? 0),
          })),
          feedback: feedbackMap[submissionId] ?? '',
          publish,
        }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['assessor-queue'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Grading failed.'),
  });

  return (
    <PortalLayout
      portalTitle="Assessor Portal"
      navItems={assessorNav}
      breadcrumbs={[{ label: 'Assessor' }, { label: 'Grading Queue' }]}
    >
      <h1 className="text-2xl font-bold text-slate-900">Submission Review & Rubric Grading</h1>
      <p className="mt-1 text-sm text-slate-600">Evaluate learner submissions using structured rubrics.</p>

      <div className="mt-6 space-y-5">
        {isLoading ? (
          <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ) : (queueData?.submissions ?? []).length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No submissions in your review queue.
          </div>
        ) : (
          queueData!.submissions.map((sub) => {
            const criteria = sub.assignment.rubric?.criteria ?? [];
            return (
              <div key={sub.id} className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-medium text-indigo-600">{sub.assignment.course.title}</span>
                    <h2 className="text-lg font-semibold text-slate-900">{sub.assignment.title}</h2>
                    <p className="text-xs text-slate-500">
                      Learner: {sub.user.fullName} ({sub.user.email})
                    </p>
                  </div>
                  <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    {sub.status}
                  </span>
                </div>

                {sub.textContent && (
                  <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                    {sub.textContent}
                  </div>
                )}

                {sub.grade?.isPublished ? (
                  <p className="mt-4 text-sm font-semibold text-emerald-700">
                    Published Grade: {sub.grade.totalMarks} / {sub.grade.maxMarks} ({sub.grade.percentage}%)
                  </p>
                ) : (
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {criteria.map((c) => (
                        <div key={c.id}>
                          <label className="block text-xs font-medium text-slate-700">
                            {c.title} (Max {c.maxMarks})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={Number(c.maxMarks)}
                            value={scoresMap[sub.id]?.[c.id] ?? ''}
                            onChange={(e) =>
                              setScoresMap((m) => ({
                                ...m,
                                [sub.id]: { ...(m[sub.id] ?? {}), [c.id]: e.target.value },
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                          />
                        </div>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={feedbackMap[sub.id] ?? ''}
                      onChange={(e) => setFeedbackMap((m) => ({ ...m, [sub.id]: e.target.value }))}
                      placeholder="Written feedback for the learner..."
                      className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={gradeMutation.isPending}
                        onClick={() => gradeMutation.mutate({ submissionId: sub.id, criteria, publish: false })}
                        className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
                      >
                        Save Draft
                      </button>
                      <button
                        type="button"
                        disabled={gradeMutation.isPending}
                        onClick={() => gradeMutation.mutate({ submissionId: sub.id, criteria, publish: true })}
                        className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        Publish Grade
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {(reEvalData?.requests ?? []).length > 0 && (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Re-evaluation Requests</h2>
          <div className="mt-3 space-y-2">
            {reEvalData!.requests.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
                <div>
                  <p className="font-medium text-slate-900">{r.requester.fullName}</p>
                  <p className="text-xs text-slate-600">{r.reason}</p>
                </div>
                <span className="text-xs font-semibold text-indigo-600">{r.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
