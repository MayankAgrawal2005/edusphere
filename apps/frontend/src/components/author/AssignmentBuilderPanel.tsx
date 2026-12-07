'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Trash2 } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { SkeletonCard } from '@/components/ui/Skeleton';

interface CriterionDraft {
  localId: string;
  title: string;
  description: string;
  maxMarks: number;
}

interface ExistingAssignment {
  id: string;
  title: string;
  description: string;
  maxMarks: string;
  passingPercentage: string;
  isMandatory: boolean;
  allowResubmission: boolean;
  deadlineAt?: string | null;
  _count?: { submissions: number };
  rubric?: {
    criteria: Array<{ id: string; title: string; maxMarks: string }>;
  } | null;
}

export function AssignmentBuilderPanel({
  courseId,
  onAfterSave,
}: {
  courseId: string;
  onAfterSave?: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [passingPercentage, setPassingPercentage] = useState(50);
  const [deadlineAt, setDeadlineAt] = useState('');
  const [isMandatory, setIsMandatory] = useState(true);
  const [allowResubmission, setAllowResubmission] = useState(true);
  const [criteria, setCriteria] = useState<CriterionDraft[]>([
    { localId: 'c1', title: 'Core Implementation & Accuracy', description: '', maxMarks: 60 },
    { localId: 'c2', title: 'Code Quality & Documentation', description: '', maxMarks: 40 },
  ]);

  const { data: listData, isLoading } = useQuery({
    queryKey: ['course-assignments-builder', courseId],
    queryFn: () => apiFetch<{ assignments: ExistingAssignment[] }>(`/courses/${courseId}/assignments`),
    enabled: !!courseId,
  });

  const totalRubricMarks = useMemo(
    () => criteria.reduce((sum, c) => sum + (Number(c.maxMarks) || 0), 0),
    [criteria]
  );

  const createMutation = useMutation({
    mutationFn: async () => {
      if (title.trim().length < 3) throw new Error('Enter an assignment title (at least 3 characters).');
      if (description.trim().length < 5) throw new Error('Enter a description (at least 5 characters).');
      if (instructions.trim().length < 5) throw new Error('Enter submission instructions (at least 5 characters).');
      if (criteria.length === 0 || criteria.some((c) => c.title.trim().length < 2 || Number(c.maxMarks) <= 0)) {
        throw new Error('Every rubric criterion needs a title and positive maximum marks.');
      }

      return apiFetch<{ message: string }>('/assignments', {
        method: 'POST',
        body: JSON.stringify({
          courseId,
          title: title.trim(),
          description: description.trim(),
          instructions: instructions.trim(),
          maxMarks: totalRubricMarks,
          passingPercentage,
          allowResubmission,
          isMandatory,
          deadlineAt: deadlineAt ? new Date(deadlineAt).toISOString() : undefined,
          criteria: criteria.map((c) => ({
            title: c.title.trim(),
            description: c.description.trim() || undefined,
            maxMarks: Number(c.maxMarks),
            weight: 1,
          })),
        }),
      });
    },
    onSuccess: async (res) => {
      toast.success(res.message);
      setTitle('');
      setDescription('');
      setInstructions('');
      setDeadlineAt('');
      await queryClient.invalidateQueries({ queryKey: ['course-assignments-builder', courseId] });
      onAfterSave?.();
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : err instanceof Error ? err.message : 'Failed to create assignment.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (assignmentId: string) => apiFetch(`/assignments/${assignmentId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast.success('Assignment deleted.');
      await queryClient.invalidateQueries({ queryKey: ['course-assignments-builder', courseId] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Cannot delete assignment.'),
  });

  if (isLoading) return <SkeletonCard />;

  const existing = listData?.assignments ?? [];

  return (
    <div className="space-y-6">
      {existing.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-zinc-900">Saved Assignments in Course ({existing.length})</h3>
          <div className="space-y-2.5">
            {existing.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-xs">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{a.title}</p>
                  <p className="text-slate-500">
                    Max {a.maxMarks} marks · Pass {a.passingPercentage}% · {a.rubric?.criteria.length ?? 0} rubric criteria ·{' '}
                    {a.isMandatory ? 'Mandatory' : 'Optional'}
                  </p>
                </div>
                {(a._count?.submissions ?? 0) === 0 && (
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(a.id)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    title="Delete Draft Assignment"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-zinc-900">Create Assignment & Dynamic Rubric</h3>
            <p className="text-xs text-slate-500">
              Total Assignment Marks: <strong className="text-zinc-900">{totalRubricMarks}</strong> (calculated from rubric criteria)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Assignment Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Exploratory Data Analysis Project"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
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
              <label className="block text-xs font-semibold text-zinc-900">Deadline (Optional)</label>
              <input
                type="datetime-local"
                value={deadlineAt}
                onChange={(e) => setDeadlineAt(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-zinc-900">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize what the learner will build or analyze..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-zinc-900">Submission Instructions (Text & File Guidance)</label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Explain required deliverables, file formats (PDF, ZIP, etc.), and evaluation expectations..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-xs">
          <label className="flex items-center gap-2 font-medium text-zinc-900">
            <input type="checkbox" checked={isMandatory} onChange={(e) => setIsMandatory(e.target.checked)} />
            Mandatory for course completion
          </label>
          <label className="flex items-center gap-2 font-medium text-zinc-900">
            <input type="checkbox" checked={allowResubmission} onChange={(e) => setAllowResubmission(e.target.checked)} />
            Allow resubmission if not passed
          </label>
        </div>

        {/* Dynamic Rubric Criteria */}
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Rubric Criteria ({criteria.length})
            </h4>
            <button
              type="button"
              onClick={() =>
                setCriteria((prev) => [
                  ...prev,
                  { localId: `c-${Date.now()}`, title: '', description: '', maxMarks: 20 },
                ])
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" /> Add Criterion
            </button>
          </div>

          <div className="space-y-2.5">
            {criteria.map((c, idx) => (
              <div key={c.localId} className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 md:grid-cols-12">
                <div className="md:col-span-5">
                  <input
                    value={c.title}
                    onChange={(e) =>
                      setCriteria((prev) => prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))
                    }
                    placeholder="Criterion title (e.g., Data Cleaning)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                  />
                </div>
                <div className="md:col-span-4">
                  <input
                    value={c.description}
                    onChange={(e) =>
                      setCriteria((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x))
                      )
                    }
                    placeholder="Optional grading guidance"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <input
                    type="number"
                    min={1}
                    value={c.maxMarks}
                    onChange={(e) =>
                      setCriteria((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, maxMarks: Number(e.target.value) } : x))
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div className="md:col-span-1 flex items-center justify-end">
                  {criteria.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setCriteria((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <LoadingButton
          type="button"
          loading={createMutation.isPending}
          loadingText="Saving Assignment..."
          onClick={() => createMutation.mutate()}
        >
          Save Assignment & Rubric ({totalRubricMarks} Marks)
        </LoadingButton>
      </div>
    </div>
  );
}
