'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BookCheck, BookOpen, BookPlus, FileEdit, Wrench } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonCard } from '@/components/ui/Skeleton';

export default function AuthorOverviewPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['author-courses'],
    queryFn: () =>
      apiFetch<{
        courses: Array<{
          id: string;
          title: string;
          slug: string;
          status: string;
          reviewNotes?: string | null;
          category: { name: string };
        }>;
      }>('/courses?scope=author'),
  });

  const courses = data?.courses ?? [];
  const published = courses.filter((c) => c.status === 'PUBLISHED').length;
  const inReview = courses.filter((c) => c.status === 'IN_REVIEW').length;
  const drafts = courses.filter((c) => ['DRAFT', 'CHANGES_REQUESTED'].includes(c.status)).length;

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author' }, { label: 'Overview' }]}
    >
      <PageHeader
        title="Course Author Studio"
        description="Design structured curricula, build lessons and assessments, and submit courses for publishing."
        actions={
          <div className="flex gap-2">
            <Link
              href="/author/builder"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-slate-50"
            >
              <Wrench className="h-4 w-4 text-[#0D9488]" />
              Open Course Builder
            </Link>
            <Link
              href="/author/courses/create"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
            >
              <BookPlus className="h-4 w-4" />
              Create Course
            </Link>
          </div>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <SkeletonCard key={i} />)}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total Authored" value={courses.length} icon={<BookOpen className="h-5 w-5" />} tone="mint" />
            <StatCard label="Published" value={published} icon={<BookCheck className="h-5 w-5" />} tone="peach" />
            <StatCard label="In Review" value={inReview} icon={<BookCheck className="h-5 w-5" />} tone="amber" />
            <StatCard label="Drafts / Changes" value={drafts} icon={<FileEdit className="h-5 w-5" />} tone="lavender" />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-zinc-900">Recent Authored Courses</h2>
              <Link href="/author/courses" className="text-xs font-semibold text-[#0D9488] hover:underline">
                View all →
              </Link>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {courses.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="font-semibold text-zinc-900">{c.title}</p>
                    <p className="text-xs text-slate-500">{c.category.name}</p>
                    {c.reviewNotes && (
                      <p className="mt-1 text-xs font-medium text-amber-700">Admin Feedback: {c.reviewNotes}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={c.status} />
                    <Link
                      href={`/author/builder?courseId=${c.id}`}
                      className="text-xs font-semibold text-[#0D9488] hover:underline"
                    >
                      Edit in Builder →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
