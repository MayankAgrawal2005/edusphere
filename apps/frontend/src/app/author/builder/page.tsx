'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CurriculumBuilderPanel } from '@/components/author/CurriculumBuilderPanel';
import { SkeletonCard } from '@/components/ui/Skeleton';

function AuthorCourseBuilderInner() {
  const searchParams = useSearchParams();
  const [courseId, setCourseId] = useState(searchParams.get('courseId') ?? '');

  const { data: coursesData, isLoading } = useQuery({
    queryKey: ['author-courses-builder'],
    queryFn: () =>
      apiFetch<{ courses: Array<{ id: string; title: string; status: string }> }>('/courses?scope=author'),
  });

  const activeCourseId = courseId || coursesData?.courses[0]?.id || '';
  const activeCourse = coursesData?.courses.find((c) => c.id === activeCourseId);

  useEffect(() => {
    const p = searchParams.get('courseId');
    if (p) setCourseId(p);
  }, [searchParams]);

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'Curriculum Builder' }]}
    >
      <PageHeader
        title="Course Curriculum Builder"
        description="Manage modules, lessons, videos, Markdown content, and downloadable resources."
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="w-full max-w-md">
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Select Course
          </label>
          <select
            value={activeCourseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium"
          >
            {(coursesData?.courses ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        {activeCourse && <StatusBadge status={activeCourse.status} />}
      </div>

      {isLoading ? (
        <SkeletonCard />
      ) : activeCourseId ? (
        <CurriculumBuilderPanel courseId={activeCourseId} />
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Create a course first to start building its curriculum.
        </div>
      )}
    </PortalShell>
  );
}

export default function AuthorCourseBuilderPage() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <AuthorCourseBuilderInner />
    </Suspense>
  );
}
