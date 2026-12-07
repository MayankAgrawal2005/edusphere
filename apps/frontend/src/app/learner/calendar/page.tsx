'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';

export default function LearnerCalendarPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['my-calendar'],
    queryFn: () =>
      apiFetch<{
        events: Array<{
          id: string;
          title: string;
          eventType: string;
          startsAt: string;
          course?: { title: string } | null;
        }>;
      }>('/calendar'),
  });

  return (
    <PortalShell
      portalTitle="Learner Portal"
      sections={learnerSections}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Calendar' }]}
    >
      <PageHeader
        title="Learning Calendar"
        description="Upcoming course deadlines and scheduled events (Asia/Kolkata)."
        actions={
          <a
            href="/api/v1/calendar/export.ics"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
          >
            <Download className="h-4 w-4" />
            Download .ics
          </a>
        }
      />

      {isLoading ? (
        <SkeletonCard />
      ) : (data?.events ?? []).length === 0 ? (
        <EmptyState title="No upcoming calendar events" description="Deadlines for your enrolled courses will appear here." />
      ) : (
        <div className="space-y-3">
          {data!.events.map((ev) => (
            <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div>
                <span className="text-xs font-semibold text-[#0D9488]">{ev.eventType.replace(/_/g, ' ')}</span>
                <h2 className="text-sm font-bold text-zinc-900">{ev.title}</h2>
                {ev.course && <p className="text-xs text-slate-500">{ev.course.title}</p>}
              </div>
              <span className="text-xs font-semibold text-slate-700">{formatDateTimeIST(ev.startsAt)}</span>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
