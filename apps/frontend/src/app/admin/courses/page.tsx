'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formatPaiseToINR } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { SearchInput } from '@/components/ui/SearchInput';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';

interface AdminCourseItem {
  id: string;
  title: string;
  difficulty: string;
  isFree: boolean;
  pricePaise: number;
  status: string;
  category: { name: string };
  author: { fullName: string };
  _count: { enrollments: number; topics: number };
}

export default function AdminAllCoursesPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-all-courses', search, status],
    queryFn: () =>
      apiFetch<{ courses: AdminCourseItem[] }>(
        `/courses?scope=admin&${new URLSearchParams({
          ...(search ? { search } : {}),
          ...(status ? { status } : {}),
        }).toString()}`
      ),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'All Courses' }]}
    >
      <PageHeader
        title="All Courses"
        description="View every course across draft, review, published, and archived states."
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <SearchInput value={search} onChange={setSearch} placeholder="Search courses..." className="flex-1" />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="IN_REVIEW">In Review</option>
          <option value="CHANGES_REQUESTED">Changes Requested</option>
          <option value="PUBLISHED">Published</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      {isLoading ? (
        <SkeletonTable rows={5} cols={6} />
      ) : error ? (
        <ErrorState message={error instanceof Error ? error.message : 'Unable to load courses.'} onRetry={() => void refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Course</th>
                <th className="px-5 py-3.5">Author</th>
                <th className="px-5 py-3.5">Level & Price</th>
                <th className="px-5 py-3.5">Enrollments</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.courses ?? []).map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <p className="font-semibold text-zinc-900">{c.title}</p>
                    <p className="text-xs text-slate-500">{c.category.name} · {c._count.topics} modules</p>
                  </td>
                  <td className="px-5 py-4 text-slate-700">{c.author.fullName}</td>
                  <td className="px-5 py-4 text-xs">
                    <span className="font-semibold text-zinc-900">{c.isFree ? 'Free' : formatPaiseToINR(c.pricePaise)}</span>
                    <span className="ml-2 text-slate-500">{c.difficulty}</span>
                  </td>
                  <td className="px-5 py-4 font-medium">{c._count.enrollments}</td>
                  <td className="px-5 py-4"><StatusBadge status={c.status} /></td>
                  <td className="px-5 py-4 text-right">
                    <Link
                      href={`/admin/courses/review/${c.id}`}
                      className="text-xs font-semibold text-[#0D9488] hover:underline"
                    >
                      Inspect & Govern
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
