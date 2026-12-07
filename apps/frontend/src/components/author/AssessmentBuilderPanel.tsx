'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { SkeletonCard } from '@/components/ui/Skeleton';

export interface QuestionDraft {
  localId: string;
  prompt: string;
  explanation: string;
  allowMultiple: boolean;
  marks: number;
  negativeMarks: number;
  options: Array<{ label: string; isCorrect: boolean }>;
}

interface ExistingAssessment {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  timeLimitMinutes: number;
  maxAttempts: number;
  passingPercentage: string;
  negativeMarking: boolean;
  isMandatory: boolean;
  availableFrom?: string | null;
  deadlineAt?: string | null;
  currentVersion: number;
  versions: Array<{
    versionNumber: number;
    totalMarks: string;
    questions: Array<{
      id: string;
      prompt: string;
      explanation?: string | null;
      allowMultiple: boolean;
      marks: string;
      negativeMarks: string;
      options: Array<{ id: string; label: string; isCorrect: boolean }>;
    }>;
  }>;
}

function createEmptyQuestion(): QuestionDraft {
  return {
    localId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    prompt: '',
    explanation: '',
    allowMultiple: false,
    marks: 5,
    negativeMarks: 0,
    options: [
      { label: '', isCorrect: false },
      { label: '', isCorrect: false },
      { label: '', isCorrect: false },
      { label: '', isCorrect: false },
    ],
  };
}

export function AssessmentBuilderPanel({
  courseId,
  onAfterSave,
}: {
  courseId: string;
  onAfterSave?: () => void;
}) {
  const queryClient = useQueryClient();
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('Read each question carefully and select the best answer(s).');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(30);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [passingPercentage, setPassingPercentage] = useState(60);
  const [negativeMarking, setNegativeMarking] = useState(false);
  const [isMandatory, setIsMandatory] = useState(true);
  const [availableFrom, setAvailableFrom] = useState('');
  const [deadlineAt, setDeadlineAt] = useState('');
  const [questions, setQuestions] = useState<QuestionDraft[]>([createEmptyQuestion()]);

  const [showPreview, setShowPreview] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvPreviewRows, setCsvPreviewRows] = useState<QuestionDraft[]>([]);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [showBankModal, setShowBankModal] = useState(false);

  const { data: listData, isLoading } = useQuery({
    queryKey: ['course-assessments-builder', courseId],
    queryFn: () => apiFetch<{ assessments: ExistingAssessment[] }>(`/courses/${courseId}/assessments`),
    enabled: !!courseId,
  });

  const { data: bankData } = useQuery({
    queryKey: ['author-question-bank'],
    queryFn: () =>
      apiFetch<{
        questions: Array<{
          id: string;
          prompt: string;
          explanation?: string | null;
          allowMultiple: boolean;
          marks: string;
          negativeMarks: string;
          options: Array<{ label: string; isCorrect: boolean }>;
          assessmentVersion?: { assessment: { title: string; course: { title: string } } };
        }>;
      }>('/author/question-bank'),
    enabled: showBankModal,
  });

  const totalMarks = useMemo(
    () => questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0),
    [questions]
  );

  const resetForm = () => {
    setEditingAssessmentId(null);
    setTitle('');
    setDescription('');
    setInstructions('Read each question carefully and select the best answer(s).');
    setTimeLimitMinutes(30);
    setMaxAttempts(3);
    setPassingPercentage(60);
    setNegativeMarking(false);
    setIsMandatory(true);
    setAvailableFrom('');
    setDeadlineAt('');
    setQuestions([createEmptyQuestion()]);
  };

  const loadForEdit = (a: ExistingAssessment) => {
    const latest = a.versions[0];
    setEditingAssessmentId(a.id);
    setTitle(a.title);
    setDescription(a.description ?? '');
    setInstructions(a.instructions ?? '');
    setTimeLimitMinutes(a.timeLimitMinutes);
    setMaxAttempts(a.maxAttempts);
    setPassingPercentage(Number(a.passingPercentage));
    setNegativeMarking(a.negativeMarking);
    setIsMandatory(a.isMandatory);
    setAvailableFrom(a.availableFrom ? a.availableFrom.slice(0, 16) : '');
    setDeadlineAt(a.deadlineAt ? a.deadlineAt.slice(0, 16) : '');
    setQuestions(
      latest && latest.questions.length > 0
        ? latest.questions.map((q) => ({
            localId: q.id,
            prompt: q.prompt,
            explanation: q.explanation ?? '',
            allowMultiple: q.allowMultiple,
            marks: Number(q.marks),
            negativeMarks: Number(q.negativeMarks),
            options: q.options.map((o) => ({ label: o.label, isCorrect: o.isCorrect })),
          }))
        : [createEmptyQuestion()]
    );
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (title.trim().length < 3) throw new Error('Enter an assessment title (at least 3 characters).');
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        if (q.prompt.trim().length < 3) throw new Error(`Question ${i + 1}: enter a question prompt.`);
        const validOpts = q.options.filter((o) => o.label.trim().length > 0);
        if (validOpts.length < 2) throw new Error(`Question ${i + 1}: enter at least 2 non-empty options.`);
        const correctCount = validOpts.filter((o) => o.isCorrect).length;
        if (!q.allowMultiple && correctCount !== 1) {
          throw new Error(`Question ${i + 1}: select exactly 1 correct answer.`);
        }
        if (q.allowMultiple && correctCount < 1) {
          throw new Error(`Question ${i + 1}: select at least 1 correct answer.`);
        }
      }

      const payload = {
        courseId,
        title: title.trim(),
        description: description.trim() || undefined,
        instructions: instructions.trim() || undefined,
        timeLimitMinutes,
        maxAttempts,
        passingPercentage,
        negativeMarking,
        isMandatory,
        availableFrom: availableFrom ? new Date(availableFrom).toISOString() : null,
        deadlineAt: deadlineAt ? new Date(deadlineAt).toISOString() : null,
        questions: questions.map((q) => ({
          prompt: q.prompt.trim(),
          explanation: q.explanation.trim() || undefined,
          allowMultiple: q.allowMultiple,
          marks: Number(q.marks) || 1,
          negativeMarks: negativeMarking ? Number(q.negativeMarks) || 0 : 0,
          options: q.options.filter((o) => o.label.trim().length > 0).map((o) => ({
            label: o.label.trim(),
            isCorrect: o.isCorrect,
          })),
        })),
      };

      if (editingAssessmentId) {
        return apiFetch<{ message: string }>(`/assessments/${editingAssessmentId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<{ message: string }>('/assessments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async (res) => {
      toast.success(res.message);
      resetForm();
      await queryClient.invalidateQueries({ queryKey: ['course-assessments-builder', courseId] });
      await queryClient.invalidateQueries({ queryKey: ['author-question-bank'] });
      onAfterSave?.();
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : err instanceof Error ? err.message : 'Unable to save assessment.');
    },
  });

  const validateCsvMutation = useMutation({
    mutationFn: () =>
      apiFetch<{
        valid_count?: number;
        errors?: string[];
        questions?: Array<{
          prompt: string;
          options: Array<{ label: string; is_correct: boolean }>;
          marks?: number;
          explanation?: string;
        }>;
      }>('/assessments/csv/validate', {
        method: 'POST',
        body: JSON.stringify({ csvContent: csvText }),
      }),
    onSuccess: (res) => {
      setCsvErrors(res.errors ?? []);
      const parsed: QuestionDraft[] = (res.questions ?? []).map((q, idx) => ({
        localId: `csv-${Date.now()}-${idx}`,
        prompt: q.prompt,
        explanation: q.explanation ?? '',
        allowMultiple: q.options.filter((o) => o.is_correct).length > 1,
        marks: Number(q.marks ?? 5),
        negativeMarks: 0,
        options: q.options.map((o) => ({ label: o.label, isCorrect: o.is_correct })),
      }));
      setCsvPreviewRows(parsed);
      if (parsed.length > 0) {
        toast.success(`Parsed ${parsed.length} valid question(s) from CSV.`);
      }
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'CSV validation failed.'),
  });

  const updateQuestion = (idx: number, patch: Partial<QuestionDraft>) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const setOptionCorrect = (qIdx: number, optIdx: number, allowMultiple: boolean) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        return {
          ...q,
          options: q.options.map((o, j) => {
            if (allowMultiple) {
              return j === optIdx ? { ...o, isCorrect: !o.isCorrect } : o;
            }
            return { ...o, isCorrect: j === optIdx };
          }),
        };
      })
    );
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  if (isLoading) return <SkeletonCard />;

  const existingAssessments = listData?.assessments ?? [];

  return (
    <div className="space-y-6">
      {/* Existing Assessments List */}
      {existingAssessments.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-zinc-900">
              Saved Assessments in Course ({existingAssessments.length})
            </h3>
            {editingAssessmentId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-[#0D9488] hover:underline"
              >
                + Create Another Assessment
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {existingAssessments.map((a) => {
              const v = a.versions[0];
              return (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">{a.title}</p>
                    <p className="text-xs text-slate-500">
                      v{a.currentVersion} · {v?.questions.length ?? 0} question(s) · {v?.totalMarks ?? 0} marks · Pass {a.passingPercentage}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadForEdit(a)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-800 hover:border-[#0D9488]"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Assessment Settings */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-zinc-900">
              {editingAssessmentId ? 'Edit Assessment (Creates New Version)' : 'Create New Assessment'}
            </h3>
            <p className="text-xs text-slate-500">
              {questions.length} question(s) · Total Marks: <strong className="text-zinc-900">{totalMarks}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowCsvModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:border-[#0D9488]"
            >
              <Upload className="h-3.5 w-3.5" /> Import CSV
            </button>
            <button
              type="button"
              onClick={() => setShowBankModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:border-[#0D9488]"
            >
              <BookMarked className="h-3.5 w-3.5" /> Question Bank
            </button>
            <button
              type="button"
              onClick={() => setShowPreview(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:border-[#0D9488]"
            >
              <Eye className="h-3.5 w-3.5" /> Preview
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Assessment Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Data Analytics Knowledge Check"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional assessment overview..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-zinc-900">Instructions for Learners</label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Time Limit (min)</label>
            <input
              type="number"
              min={1}
              value={timeLimitMinutes}
              onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Max Attempts</label>
            <input
              type="number"
              min={1}
              value={maxAttempts}
              onChange={(e) => setMaxAttempts(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Passing (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={passingPercentage}
              onChange={(e) => setPassingPercentage(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Available From</label>
            <input
              type="datetime-local"
              value={availableFrom}
              onChange={(e) => setAvailableFrom(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Deadline</label>
            <input
              type="datetime-local"
              value={deadlineAt}
              onChange={(e) => setDeadlineAt(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-xs">
          <label className="flex items-center gap-2 font-medium text-zinc-900">
            <input type="checkbox" checked={isMandatory} onChange={(e) => setIsMandatory(e.target.checked)} />
            Mandatory for course completion
          </label>
          <label className="flex items-center gap-2 font-medium text-zinc-900">
            <input type="checkbox" checked={negativeMarking} onChange={(e) => setNegativeMarking(e.target.checked)} />
            Enable negative marking
          </label>
        </div>
      </div>

      {/* Dynamic Question Cards */}
      <div className="space-y-4">
        {questions.map((q, qIdx) => {
          const correctCount = q.options.filter((o) => o.isCorrect).length;
          return (
            <div key={q.localId} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-[#0D9488]">
                    Question {qIdx + 1}
                  </span>
                  <span className="text-xs text-slate-500">
                    {correctCount === 0
                      ? '⚠ Select correct answer'
                      : `${correctCount} correct selected`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions((prev) => [
                        ...prev,
                        {
                          ...q,
                          localId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          options: q.options.map((o) => ({ ...o })),
                        },
                      ])
                    }
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:text-[#0D9488]"
                    title="Duplicate Question"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={qIdx === 0}
                    onClick={() => moveQuestion(qIdx, -1)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 disabled:opacity-40"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={qIdx === questions.length - 1}
                    onClick={() => moveQuestion(qIdx, 1)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 disabled:opacity-40"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      title="Delete Question"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-900">Question Text</label>
                <textarea
                  rows={2}
                  value={q.prompt}
                  onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                  placeholder="Enter the question prompt..."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-900">Question Type</label>
                  <select
                    value={q.allowMultiple ? 'MULTI' : 'SINGLE'}
                    onChange={(e) => {
                      const allowMultiple = e.target.value === 'MULTI';
                      updateQuestion(qIdx, {
                        allowMultiple,
                        options: q.options.map((o) => ({ ...o, isCorrect: false })),
                      });
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                  >
                    <option value="SINGLE">Single Correct MCQ</option>
                    <option value="MULTI">Multiple Correct MCQ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-900">Marks</label>
                  <input
                    type="number"
                    min={1}
                    value={q.marks}
                    onChange={(e) => updateQuestion(qIdx, { marks: Number(e.target.value) })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                {negativeMarking && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-900">Negative Marks</label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={q.negativeMarks}
                      onChange={(e) => updateQuestion(qIdx, { negativeMarks: Number(e.target.value) })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-900">
                    Answer Options (select {q.allowMultiple ? 'one or more correct' : 'exact correct answer'})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updateQuestion(qIdx, { options: [...q.options, { label: '', isCorrect: false }] })
                    }
                    className="text-xs font-semibold text-[#0D9488] hover:underline"
                  >
                    + Add Option
                  </button>
                </div>
                {q.options.map((opt, oIdx) => (
                  <div key={oIdx} className="flex items-center gap-2.5">
                    <input
                      type={q.allowMultiple ? 'checkbox' : 'radio'}
                      name={`correct-${q.localId}`}
                      checked={opt.isCorrect}
                      onChange={() => setOptionCorrect(qIdx, oIdx, q.allowMultiple)}
                      className="h-4 w-4 accent-[#0D9488]"
                      title="Mark as correct answer"
                    />
                    <span className="w-6 text-xs font-bold text-slate-500">
                      {String.fromCharCode(65 + oIdx)}.
                    </span>
                    <input
                      value={opt.label}
                      onChange={(e) =>
                        updateQuestion(qIdx, {
                          options: q.options.map((o, j) => (j === oIdx ? { ...o, label: e.target.value } : o)),
                        })
                      }
                      placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                    {q.options.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateQuestion(qIdx, {
                            options: q.options.filter((_, j) => j !== oIdx),
                          })
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-900">Answer Explanation (shown after grading)</label>
                <input
                  value={q.explanation}
                  onChange={(e) => updateQuestion(qIdx, { explanation: e.target.value })}
                  placeholder="Explain why the correct answer is right..."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <button
          type="button"
          onClick={() => setQuestions((prev) => [...prev, createEmptyQuestion()])}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#0D9488] bg-teal-50 px-4 py-2 text-xs font-semibold text-[#0F766E] hover:bg-teal-100"
        >
          <Plus className="h-4 w-4" /> Add Question
        </button>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-600">
            Total: <strong>{questions.length}</strong> question(s) · <strong>{totalMarks}</strong> marks
          </span>
          <LoadingButton
            type="button"
            loading={saveMutation.isPending}
            loadingText="Saving Assessment..."
            onClick={() => saveMutation.mutate()}
          >
            {editingAssessmentId ? 'Save New Assessment Version' : 'Save Assessment'}
          </LoadingButton>
        </div>
      </div>

      {/* Preview Modal */}
      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-lg font-bold text-zinc-900">{title || 'Untitled Assessment'}</h4>
                <p className="text-xs text-slate-500">
                  {questions.length} question(s) · {totalMarks} marks · {timeLimitMinutes} min · Pass {passingPercentage}%
                </p>
              </div>
              <button type="button" onClick={() => setShowPreview(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            {questions.map((q, idx) => (
              <div key={q.localId} className="rounded-xl border border-slate-200 p-4 space-y-2">
                <p className="text-sm font-semibold text-zinc-900">
                  Q{idx + 1}. {q.prompt || '(No prompt)'} <span className="text-xs text-[#0D9488]">({q.marks} marks)</span>
                </p>
                <div className="space-y-1 text-xs">
                  {q.options.map((o, oIdx) => (
                    <div
                      key={oIdx}
                      className={`rounded-lg px-3 py-1.5 ${
                        o.isCorrect ? 'bg-emerald-50 font-semibold text-emerald-800' : 'bg-slate-50 text-slate-700'
                      }`}
                    >
                      {String.fromCharCode(65 + oIdx)}. {o.label || '(Empty)'} {o.isCorrect && '✓'}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 p-4">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-zinc-900">Import Questions from CSV</h4>
              <button type="button" onClick={() => setShowCsvModal(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="prompt,option_a,option_b,option_c,option_d,correct_option,marks,explanation"
              className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
            />
            {csvErrors.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-1">
                {csvErrors.map((e, i) => <p key={i}>• {e}</p>)}
              </div>
            )}
            <div className="flex gap-2">
              <LoadingButton
                type="button"
                variant="outline"
                loading={validateCsvMutation.isPending}
                loadingText="Validating CSV..."
                onClick={() => validateCsvMutation.mutate()}
              >
                Validate & Preview CSV
              </LoadingButton>
              {csvPreviewRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuestions((prev) => [...prev.filter((q) => q.prompt.trim()), ...csvPreviewRows]);
                    setShowCsvModal(false);
                    toast.success(`Added ${csvPreviewRows.length} question(s) from CSV.`);
                  }}
                  className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white"
                >
                  Add {csvPreviewRows.length} Questions
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Question Bank Modal */}
      {showBankModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-zinc-900">Select from Question Bank</h4>
              <button type="button" onClick={() => setShowBankModal(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            {(bankData?.questions ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No saved questions in your Question Bank yet.</p>
            ) : (
              <div className="space-y-2.5">
                {bankData!.questions.map((bq) => (
                  <div key={bq.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-xs">
                    <div>
                      <p className="font-semibold text-zinc-900">{bq.prompt}</p>
                      <p className="mt-1 text-slate-500">
                        {bq.assessmentVersion?.assessment.course.title} · {bq.marks} marks · {bq.options.length} options
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setQuestions((prev) => [
                          ...prev.filter((q) => q.prompt.trim()),
                          {
                            localId: `bank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            prompt: bq.prompt,
                            explanation: bq.explanation ?? '',
                            allowMultiple: bq.allowMultiple,
                            marks: Number(bq.marks),
                            negativeMarks: Number(bq.negativeMarks),
                            options: bq.options.map((o) => ({ label: o.label, isCorrect: o.isCorrect })),
                          },
                        ]);
                        toast.success('Question added from bank.');
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0D9488] px-2.5 py-1.5 font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
