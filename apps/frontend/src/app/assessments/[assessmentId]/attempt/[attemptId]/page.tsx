'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Clock, CheckCircle2, XCircle, RotateCcw, ArrowLeft } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface AttemptData {
  attempt: {
    id: string;
    attemptNumber: number;
    status: string;
    startedAt: string;
    submittedAt?: string | null;
    expiresAt: string;
    answers: Array<{ questionId: string; selectedOptionIds: string[] }>;
    result?: {
      earnedMarks: string;
      totalMarks: string;
      percentage: string;
      passed: boolean;
      isPublished: boolean;
      breakdownJson?: Array<{
        question_id: string;
        status: 'CORRECT' | 'INCORRECT' | 'PARTIALLY_CORRECT' | 'UNANSWERED';
        is_correct: boolean;
        earned_marks: string;
        max_marks: string;
      }>;
    } | null;
    assessmentVersion: {
      passingPercentage: string;
      assessment: {
        id: string;
        title: string;
        instructions?: string | null;
        courseId: string;
        maxAttempts: number;
        passingPercentage: string;
      };
      questions: Array<{
        id: string;
        prompt: string;
        marks: string;
        allowMultiple: boolean;
        explanation?: string | null;
        options: Array<{ id: string; label: string; isCorrect?: boolean }>;
      }>;
    };
  };
  attemptHistory: Array<{
    id: string;
    attemptNumber: number;
    status: string;
    startedAt: string;
    submittedAt?: string | null;
    result?: {
      earnedMarks: string;
      totalMarks: string;
      percentage: string;
      passed: boolean;
    } | null;
  }>;
  statistics: {
    totalQuestions: number;
    answeredQuestions: number;
    correctQuestions: number;
    incorrectQuestions: number;
    partiallyCorrectQuestions: number;
    unansweredQuestions: number;
  };
  attemptStats: {
    attemptsUsed: number;
    maxAttempts: number;
    remainingAttempts: number;
    activeAttemptId: string | null;
  };
}

export default function AssessmentAttemptPage({
  params,
}: {
  params: Promise<{ assessmentId: string; attemptId: string }>;
}) {
  const { assessmentId, attemptId } = use(params);
  const router = useRouter();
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
      void queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Submission failed.');
    },
  });

  const retakeMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ attempt: { id: string } }>(`/assessments/${assessmentId}/attempts`, { method: 'POST' }),
    onSuccess: (res) => {
      router.push(`/assessments/${assessmentId}/attempt/${res.attempt.id}`);
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to start retake.');
    },
  });

  if (isLoading || !data) {
    return <div className="p-10 text-center text-sm text-slate-500">Loading assessment...</div>;
  }

  const { attempt, attemptHistory, statistics, attemptStats } = data;
  const questions = attempt.assessmentVersion.questions;
  const isGraded = attempt.status !== 'IN_PROGRESS' && Boolean(attempt.result?.isPublished);
  const answeredCount = isGraded
    ? statistics.answeredQuestions
    : questions.filter((q) => (selectedMap[q.id]?.length ?? 0) > 0).length;
  const unansweredCount = isGraded
    ? statistics.unansweredQuestions
    : questions.length - answeredCount;

  const breakdownMap = new Map(
    (attempt.result?.breakdownJson ?? []).map((b) => [b.question_id, b])
  );
  const correctCount = isGraded ? statistics.correctQuestions : 0;
  const incorrectCount = isGraded ? statistics.incorrectQuestions : 0;
  const remainingAttempts = attemptStats.remainingAttempts;

  const timeTakenSec =
    attempt.submittedAt && attempt.startedAt
      ? Math.max(
          1,
          Math.floor(
            (new Date(attempt.submittedAt).getTime() - new Date(attempt.startedAt).getTime()) / 1000
          )
        )
      : null;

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
    <div className="min-h-screen bg-[#F8FAFC] py-8 px-4">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6">
          <div>
            <Link
              href={`/learn/${attempt.assessmentVersion.assessment.courseId}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:underline mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Return to Course
            </Link>
            <h1 className="text-xl font-bold text-zinc-900">
              {attempt.assessmentVersion.assessment.title}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Attempt #{attempt.attemptNumber} of {attempt.assessmentVersion.assessment.maxAttempts} · Pass Threshold:{' '}
              {attempt.assessmentVersion.passingPercentage}%
            </p>
          </div>
          {attempt.status === 'IN_PROGRESS' && (
            <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-semibold text-[#0F766E]">
              <Clock className="h-4 w-4" />
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </div>
          )}
        </div>

        {/* Result Summary */}
        {attempt.result && (
          <div
            className={`rounded-2xl border p-6 space-y-5 ${
              attempt.result.passed
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-rose-200 bg-rose-50/70'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-full border-4 text-lg font-extrabold ${
                    attempt.result.passed
                      ? 'border-emerald-500 bg-white text-emerald-700'
                      : 'border-rose-500 bg-white text-rose-700'
                  }`}
                >
                  {Math.round(Number(attempt.result.percentage))}%
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    {attempt.result.passed ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600" />
                    )}
                    <h2 className="text-lg font-bold text-zinc-900">
                      {attempt.result.passed ? 'Assessment Passed' : 'Not Passed'}
                    </h2>
                  </div>
                  <p className="text-sm text-slate-700 mt-0.5">
                    Score: <strong>{attempt.result.earnedMarks}</strong> / {attempt.result.totalMarks} marks (Required:{' '}
                    {attempt.assessmentVersion.passingPercentage}%)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {attemptStats.activeAttemptId ? (
                  <Link
                    href={`/assessments/${assessmentId}/attempt/${attemptStats.activeAttemptId}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                  >
                    Resume Active Attempt
                  </Link>
                ) : remainingAttempts > 0 ? (
                  <LoadingButton
                    type="button"
                    size="sm"
                    loading={retakeMutation.isPending}
                    loadingText="Starting Retake..."
                    onClick={() => retakeMutation.mutate()}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" /> Retake Assessment ({remainingAttempts} left)
                  </LoadingButton>
                ) : (
                  <span className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600">
                    No Attempts Remaining
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 text-xs">
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <p className="text-slate-500">Total Questions</p>
                <p className="mt-0.5 text-sm font-bold text-zinc-900">{questions.length}</p>
              </div>
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <p className="text-slate-500">Answered</p>
                <p className="mt-0.5 text-sm font-bold text-zinc-900">{answeredCount}</p>
              </div>
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <p className="text-slate-500">Correct</p>
                <p className="mt-0.5 text-sm font-bold text-emerald-700">{correctCount}</p>
              </div>
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <p className="text-slate-500">Incorrect</p>
                <p className="mt-0.5 text-sm font-bold text-rose-700">{Math.max(0, incorrectCount)}</p>
              </div>
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <p className="text-slate-500">Unanswered</p>
                <p className="mt-0.5 text-sm font-bold text-zinc-900">{unansweredCount}</p>
              </div>
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <p className="text-slate-500">Time Taken</p>
                <p className="mt-0.5 text-sm font-bold text-zinc-900">
                  {timeTakenSec ? `${Math.floor(timeTakenSec / 60)}m ${timeTakenSec % 60}s` : '—'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Questions */}
        <div className="space-y-4">
          {questions.map((q, idx) => {
            const selected = selectedMap[q.id] ?? [];
            const breakdown = breakdownMap.get(q.id);
            const qStatus = breakdown?.status ?? (selected.length > 0 ? 'INCORRECT' : 'UNANSWERED');
            return (
              <div key={q.id} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-zinc-900">
                        Q{idx + 1}. {q.prompt}
                      </p>
                      {isGraded && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            qStatus === 'CORRECT'
                              ? 'bg-emerald-100 text-emerald-800'
                              : qStatus === 'PARTIALLY_CORRECT'
                                ? 'bg-amber-100 text-amber-800'
                                : qStatus === 'UNANSWERED'
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {qStatus === 'CORRECT'
                            ? 'Correct'
                            : qStatus === 'PARTIALLY_CORRECT'
                              ? 'Partially Correct'
                              : qStatus === 'UNANSWERED'
                                ? 'Unanswered'
                                : 'Incorrect'}
                        </span>
                      )}
                    </div>
                    {isGraded && selected.length === 0 && (
                      <p className="text-xs font-medium text-slate-500">Your Answer: No answer selected</p>
                    )}
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-slate-600">
                    {isGraded && breakdown
                      ? `${breakdown.earned_marks}/${q.marks} marks`
                      : `${q.marks} marks`}
                  </span>
                </div>

                <div className="space-y-2">
                  {q.options.map((o) => {
                    const isSelected = selected.includes(o.id);
                    let optionStyle = 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50';
                    if (isGraded) {
                      if (o.isCorrect) {
                        optionStyle = 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold';
                      } else if (isSelected && !o.isCorrect) {
                        optionStyle = 'border-rose-400 bg-rose-50 text-rose-900 font-semibold';
                      }
                    } else if (isSelected) {
                      optionStyle = 'border-[#0D9488] bg-[#F0FDFA] text-[#0F766E] font-medium';
                    }

                    return (
                      <button
                        key={o.id}
                        type="button"
                        disabled={attempt.status !== 'IN_PROGRESS'}
                        onClick={() => toggleOption(q.id, o.id, q.allowMultiple)}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${optionStyle}`}
                      >
                        <span>{o.label}</span>
                        <span className="flex items-center gap-2 text-xs font-bold">
                          {isGraded && isSelected && o.isCorrect && (
                            <span className="text-emerald-700">✓ Your Answer · Correct</span>
                          )}
                          {isGraded && !isSelected && o.isCorrect && (
                            <span className="text-emerald-700">✓ Correct Answer</span>
                          )}
                          {isGraded && isSelected && !o.isCorrect && (
                            <span className="text-rose-700">✕ Your Answer</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {isGraded && q.explanation && (
                  <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                    <strong>Explanation:</strong> {q.explanation}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {attempt.status === 'IN_PROGRESS' && (
          <div className="flex justify-end">
            <LoadingButton type="button" onClick={() => setConfirmOpen(true)}>
              Submit Assessment
            </LoadingButton>
          </div>
        )}

        {/* Attempt History */}
        {attemptHistory.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <h3 className="text-sm font-bold text-zinc-900">Attempt History</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Attempt</th>
                    <th className="py-2 pr-4">Score</th>
                    <th className="py-2 pr-4">Result</th>
                    <th className="py-2 pr-4">Submitted</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attemptHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 pr-4 font-semibold">Attempt {h.attemptNumber}</td>
                      <td className="py-2.5 pr-4">
                        {h.result ? `${h.result.earnedMarks}/${h.result.totalMarks} (${h.result.percentage}%)` : '—'}
                      </td>
                      <td className="py-2.5 pr-4">
                        <StatusBadge
                          status={h.result ? (h.result.passed ? 'COMPLETED' : 'FAILED') : h.status}
                          label={h.result ? (h.result.passed ? 'Passed' : 'Not Passed') : h.status}
                        />
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-500">
                        {h.submittedAt ? formatDateTimeIST(h.submittedAt) : 'In Progress'}
                      </td>
                      <td className="py-2.5 text-right">
                        {h.id !== attemptId ? (
                          <Link
                            href={`/assessments/${assessmentId}/attempt/${h.id}`}
                            className="text-xs font-semibold text-[#0D9488] hover:underline"
                          >
                            {h.status === 'IN_PROGRESS' ? 'Resume Attempt' : 'View Result'}
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">Current</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Submit Assessment?"
        description={
          unansweredCount > 0
            ? `You have ${unansweredCount} unanswered question(s). Are you sure you want to submit now?`
            : 'Submit your answers for deterministic grading?'
        }
        confirmLabel="Submit Assessment"
        loading={submitAttempt.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => submitAttempt.mutate()}
      />
    </div>
  );
}
