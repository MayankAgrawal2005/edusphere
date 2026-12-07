'use client';

import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';

export default function AuthorAssessmentsPage() {
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');

  const { data: coursesData } = useQuery({
    queryKey: ['author-courses'],
    queryFn: () => apiFetch<{ courses: Array<{ id: string; title: string }> }>('/courses?scope=author'),
  });

  const activeCourseId = courseId || coursesData?.courses[0]?.id || '';

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/assessments', {
        method: 'POST',
        body: JSON.stringify({
          courseId: activeCourseId,
          title,
          timeLimitMinutes: 20,
          maxAttempts: 3,
          passingPercentage: 60,
          questions: [
            {
              prompt,
              marks: 5,
              options: [
                { label: optionA, isCorrect: true },
                { label: optionB, isCorrect: false },
              ],
            },
          ],
        }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setTitle('');
      setPrompt('');
      setOptionA('');
      setOptionB('');
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to create assessment.'),
  });

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'Assessments' }]}
    >
      <PageHeader title="Create Assessment" description="Publish versioned MCQ assessments for your authored courses." />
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
          placeholder="Assessment Title"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
        />
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Question Prompt"
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
        />
        <div className="grid grid-cols-2 gap-3">
          <input
            value={optionA}
            onChange={(e) => setOptionA(e.target.value)}
            placeholder="Correct Option"
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
          <input
            value={optionB}
            onChange={(e) => setOptionB(e.target.value)}
            placeholder="Incorrect Option"
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
        <LoadingButton
          type="button"
          loading={createMutation.isPending}
          loadingText="Publishing Assessment..."
          onClick={() => createMutation.mutate()}
        >
          Create & Publish Assessment
        </LoadingButton>
      </div>
    </PortalShell>
  );
}
