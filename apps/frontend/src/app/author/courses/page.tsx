'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BookPlus, Wrench } from 'lucide-react';
import { formatPaiseToINR } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CourseFallbackThumbnail } from '@/components/illustrations';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function AuthorMyCoursesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['author-courses'],
    queryFn: () =>
      apiFetch<{
        courses: Array<{
          id: string;
          title: string;
          slug: string;
          shortDescription: string;
          thumbnailUrl?: string | null;
          difficulty: string;
          isFree: boolean;
          pricePaise: number;
          status: string;
          reviewNotes?: string | null;
          category: { name: string };
          _count: { topics: number };
        }>;
      }>('/courses?scope=author'),
  });

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'My Courses' }]}
    >
      <PageHeader
        title="My Courses"
        description="Manage your draft, in-review, and published courses."
        actions={
          <Link
            href="/author/courses/create"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
          >
            <BookPlus className="h-4 w-4" />
            Create Course
          </Link>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {[1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </div>
      ) : (data?.courses ?? []).length === 0 ? (
        <EmptyState
          title="You have not created a course yet"
          description="Create your first course using the guided Course Wizard to get started."
          action={
            <Link href="/author/courses/create" className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white">
              Create Your First Course
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {data!.courses.map((c) => (
            <div key={c.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              {c.thumbnailUrl ? (
                <img src={c.thumbnailUrl} alt={c.title} className="h-40 w-full object-cover" />
              ) : (
                <CourseFallbackThumbnail category={c.category.name} title={c.title} className="h-40 w-full" />
              )}
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0D9488]">{c.category.name}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <h2 className="mt-2.5 text-base font-bold text-zinc-900">{c.title}</h2>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{c.shortDescription}</p>
                  {c.reviewNotes && (
                    <div className="mt-2.5 rounded-lg bg-amber-50 p-2 text-xs text-amber-800 border border-amber-200">
                      Feedback: {c.reviewNotes}
                    </div>
                  )}
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs">
                  <span className="font-semibold text-zinc-900">
                    {c.isFree ? 'Free' : formatPaiseToINR(c.pricePaise)} · {c._count.topics} modules
                  </span>
                  <div className="flex gap-2">
                    <Link
                      href={`/courses/${c.slug}`}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Preview
                    </Link>
                    <Link
                      href={`/author/builder?courseId=${c.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0D9488] px-2.5 py-1.5 font-semibold text-white hover:bg-[#0F766E]"
                    >
                      <Wrench className="h-3 w-3" />
                      Builder
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
