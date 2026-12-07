'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AuthorReviewsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['author-courses'],
    queryFn: () =>
      apiFetch<{ courses: Array<{ id: string; title: string; status: string; reviewNotes?: string | null }> }>(
        '/courses?scope=author'
      ),
  });

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'Review Status' }]}
    >
      <PageHeader title="Review Status & Feedback" description="Track administrator review decisions and requested changes." />
      {isLoading ? (
        <SkeletonTable rows={4} cols={3} />
      ) : (
        <div className="space-y-3">
          {(data?.courses ?? []).map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
              <div>
                <p className="font-bold text-zinc-900">{c.title}</p>
                {c.reviewNotes && <p className="mt-1 text-xs text-amber-700">Admin Notes: {c.reviewNotes}</p>}
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={c.status} />
                <Link href={`/author/builder?courseId=${c.id}`} className="text-xs font-semibold text-[#0D9488] hover:underline">
                  Open Builder
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
