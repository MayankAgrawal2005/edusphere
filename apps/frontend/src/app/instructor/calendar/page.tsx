'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { instructorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';

export default function InstructorCalendarPage() {
  const { data } = useQuery({
    queryKey: ['my-calendar'],
    queryFn: () =>
      apiFetch<{ events: Array<{ id: string; title: string; startsAt: string }> }>('/calendar'),
  });

  return (
    <PortalShell
      portalTitle="Instructor Portal"
      sections={instructorSections}
      breadcrumbs={[{ label: 'Instructor', href: '/instructor' }, { label: 'Calendar' }]}
    >
      <PageHeader
        title="Teaching Calendar"
        actions={
          <a
            href="/api/v1/calendar/export.ics"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white"
          >
            <Download className="h-4 w-4" />
            Export .ics
          </a>
        }
      />
      {(data?.events ?? []).length === 0 ? (
        <EmptyState title="No scheduled events" description="Course deadlines and sessions will appear here." />
      ) : (
        <div className="space-y-2">
          {data!.events.map((e) => (
            <div key={e.id} className="flex justify-between rounded-xl border border-slate-200 bg-white p-4 text-sm">
              <span className="font-semibold">{e.title}</span>
              <span className="text-xs text-slate-500">{formatDateTimeIST(e.startsAt)}</span>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
