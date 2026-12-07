'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Clock, CheckCircle2, XCircle } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';

interface AttemptData {
  attempt: {
    id: string;
    status: string;
    expiresAt: string;
    answers: Array<{ questionId: string; selectedOptionIds: string[] }>;
    result?: {
      earnedMarks: string;
      totalMarks: string;
      percentage: string;
      passed: boolean;
    } | null;
    assessmentVersion: {
      assessment: { id: string; title: string; instructions?: string | null; courseId: string };
      questions: Array<{
        id: string;
        prompt: string;
        marks: string;
        allowMultiple: boolean;
        options: Array<{ id: string; label: string }>;
      }>;
    };
  };
}

export default function AssessmentAttemptPage({
  params,
}: {
  params: Promise<{ assessmentId: string; attemptId: string }>;
}) {
  const { attemptId } = use(params);
  const queryClient = useQueryClient();
  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>({});
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['assessment-attempt', attemptId],
    queryFn: () => apiFetch<AttemptData>(`/attempts/${attemptId}`),
  });

  useEffect(() => {
    if (data?.attempt.answers) {
      const initial: Record<string, string[]> = {};
      for (const a of data.attempt.answers) {
        initial[a.questionId] = a.selectedOptionIds;
      }
      setSelectedMap(initial);
    }
  }, [data?.attempt.answers]);

  useEffect(() => {
    if (!data?.attempt.expiresAt || data.attempt.status !== 'IN_PROGRESS') return;
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(data.attempt.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [data?.attempt.expiresAt, data?.attempt.status]);

  const saveAnswer = useMutation({
    mutationFn: ({ questionId, selectedOptionIds }: { questionId: string; selectedOptionIds: string[] }) =>
      apiFetch(`/attempts/${attemptId}/answers`, {
        method: 'PUT',
        body: JSON.stringify({ questionId, selectedOptionIds }),
      }),
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save answer.');
    },
  });

  const submitAttempt = useMutation({
    mutationFn: () => apiFetch<{ message: string }>(`/attempts/${attemptId}/submit`, { method: 'POST' }),
    onSuccess: (res) => {
      setConfirmOpen(false);
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['assessment-attempt', attemptId] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Submission failed.');
    },
  });

  if (isLoading || !data) {
    return <div className="p-10 text-center text-sm text-slate-500">Loading assessment...</div>;
  }

  const { attempt } = data;
  const questions = attempt.assessmentVersion.questions;
  const unansweredCount = questions.filter((q) => !(selectedMap[q.id]?.length)).length;

  const toggleOption = (qId: string, optId: string, allowMultiple: boolean) => {
    if (attempt.status !== 'IN_PROGRESS') return;
    const prev = selectedMap[qId] ?? [];
    const next = allowMultiple
      ? prev.includes(optId)
        ? prev.filter((id) => id !== optId)
        : [...prev, optId]
      : [optId];
    setSelectedMap((m) => ({ ...m, [qId]: next }));
    saveAnswer.mutate({ questionId: qId, selectedOptionIds: next });
  };

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {attempt.assessmentVersion.assessment.title}
            </h1>
            {attempt.assessmentVersion.assessment.instructions && (
              <p className="mt-1 text-sm text-slate-600">
                {attempt.assessmentVersion.assessment.instructions}
              </p>
            )}
          </div>
          {attempt.status === 'IN_PROGRESS' && (
            <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700">
              <Clock className="h-4 w-4" />
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </div>
          )}
        </div>

        {attempt.result && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-3">
              {attempt.result.passed ? (
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
              ) : (
                <XCircle className="h-8 w-8 text-red-600" />
              )}
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {attempt.result.passed ? 'Assessment Passed' : 'Assessment Not Passed'}
                </h2>
                <p className="text-sm text-slate-600">
                  Score: {attempt.result.earnedMarks} / {attempt.result.totalMarks} ({attempt.result.percentage}%)
                </p>
              </div>
            </div>
            <Link
              href={`/learn/${attempt.assessmentVersion.assessment.courseId}`}
              className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:underline"
            >
              Return to Course Player
            </Link>
          </div>
        )}

        <div className="space-y-4">
          {questions.map((q, idx) => (
            <div key={q.id} className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-start justify-between gap-4">
                <p className="text-sm font-semibold text-slate-900">
                  {idx + 1}. {q.prompt}
                </p>
                <span className="shrink-0 text-xs font-medium text-slate-500">{q.marks} marks</span>
              </div>
              <div className="mt-4 space-y-2">
                {q.options.map((opt) => {
                  const checked = (selectedMap[q.id] ?? []).includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={attempt.status !== 'IN_PROGRESS'}
                      onClick={() => toggleOption(q.id, opt.id, q.allowMultiple)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                        checked
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`h-4 w-4 shrink-0 rounded-full border ${
                          checked ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                        }`}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {attempt.status === 'IN_PROGRESS' && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Submit Assessment
            </button>
          </div>
        )}

        {confirmOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
              <h3 className="text-lg font-bold text-slate-900">Submit assessment?</h3>
              <p className="mt-2 text-sm text-slate-600">
                You will not be able to modify your answers after submission.
                {unansweredCount > 0 ? ` You have ${unansweredCount} unanswered question(s).` : ''}
              </p>
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Review Answers
                </button>
                <button
                  type="button"
                  disabled={submitAttempt.isPending}
                  onClick={() => submitAttempt.mutate()}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submitAttempt.isPending ? 'Submitting...' : 'Confirm Submit'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
