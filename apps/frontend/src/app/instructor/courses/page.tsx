'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { instructorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonCard } from '@/components/ui/Skeleton';

export default function InstructorCoursesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['instructor-courses'],
    queryFn: () =>
      apiFetch<{
        courses: Array<{
          id: string;
          title: string;
          shortDescription: string;
          status: string;
          _count: { enrollments: number };
        }>;
      }>('/courses?scope=instructor'),
  });

  return (
    <PortalShell
      portalTitle="Instructor Portal"
      sections={instructorSections}
      breadcrumbs={[{ label: 'Instructor', href: '/instructor' }, { label: 'Assigned Courses' }]}
    >
      <PageHeader title="Assigned Courses" description="Courses you are assigned to monitor and support." />
      {isLoading ? (
        <SkeletonCard />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {(data?.courses ?? []).map((c) => (
            <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <StatusBadge status={c.status} />
                <span className="text-xs font-semibold text-slate-500">{c._count.enrollments} enrolled</span>
              </div>
              <h2 className="mt-3 text-lg font-bold text-zinc-900">{c.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{c.shortDescription}</p>
              <div className="mt-4 flex gap-3">
                <Link href="/instructor/students" className="text-xs font-semibold text-[#0D9488] hover:underline">
                  Monitor Students →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
