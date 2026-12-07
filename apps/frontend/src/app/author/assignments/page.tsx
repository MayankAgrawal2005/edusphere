'use client';

import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';

export default function AuthorAssignmentsPage() {
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [criterionTitle, setCriterionTitle] = useState('Accuracy & Code Quality');
  const [criterionMax, setCriterionMax] = useState(20);

  const { data: coursesData } = useQuery({
    queryKey: ['author-courses'],
    queryFn: () => apiFetch<{ courses: Array<{ id: string; title: string }> }>('/courses?scope=author'),
  });

  const activeCourseId = courseId || coursesData?.courses[0]?.id || '';

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/assignments', {
        method: 'POST',
        body: JSON.stringify({
          courseId: activeCourseId,
          title,
          description,
          instructions,
          maxMarks: criterionMax,
          criteria: [{ title: criterionTitle, maxMarks: criterionMax, weight: 1 }],
        }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setTitle('');
      setDescription('');
      setInstructions('');
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to create assignment.'),
  });

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'Assignments' }]}
    >
      <PageHeader title="Create Assignment & Rubric" description="Define practical assignments with weighted rubric criteria." />
      <div className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <select
          value={activeCourseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
        >
          {(coursesData?.courses ?? []).map((c) => (
            <option key={c.id} value={c.id}>{c.title}</option>
          ))}
        </select>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Assignment Title"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
        />
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Assignment description"
          className="w-full rounded-xl border border-slate-300 p-3 text-sm"
        />
        <textarea
          rows={2}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Submission instructions"
          className="w-full rounded-xl border border-slate-300 p-3 text-sm"
        />
        <div className="grid grid-cols-2 gap-3">
          <input
            value={criterionTitle}
            onChange={(e) => setCriterionTitle(e.target.value)}
            placeholder="Rubric Criterion Title"
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
          <input
            type="number"
            value={criterionMax}
            onChange={(e) => setCriterionMax(Number(e.target.value))}
            placeholder="Max Marks"
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
        <LoadingButton
          type="button"
          loading={createMutation.isPending}
          loadingText="Creating Assignment..."
          onClick={() => createMutation.mutate()}
        >
          Create Assignment & Rubric
        </LoadingButton>
      </div>
    </PortalShell>
  );
}
