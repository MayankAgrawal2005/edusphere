'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { AssessmentBuilderPanel } from '@/components/author/AssessmentBuilderPanel';
import { SkeletonCard } from '@/components/ui/Skeleton';

export default function AuthorAssessmentsPage() {
  const [courseId, setCourseId] = useState('');
  const { data: coursesData, isLoading } = useQuery({
    queryKey: ['author-courses-assess'],
    queryFn: () => apiFetch<{ courses: Array<{ id: string; title: string }> }>('/courses?scope=author'),
  });

  const activeCourseId = courseId || coursesData?.courses[0]?.id || '';

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'Assessments' }]}
    >
      <PageHeader
        title="Assessment Builder"
        description="Build multi-question assessments with explicit answer keys, CSV import, and Question Bank reuse."
      />

      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Select Course
        </label>
        <select
          value={activeCourseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="mt-1.5 w-full max-w-md rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium"
        >
          {(coursesData?.courses ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <SkeletonCard />
      ) : activeCourseId ? (
        <AssessmentBuilderPanel courseId={activeCourseId} />
      ) : null}
    </PortalShell>
  );
}
