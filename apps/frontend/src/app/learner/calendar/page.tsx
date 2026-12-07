'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { PortalLayout } from '@/components/PortalLayout';
import { learnerNav } from '@/components/learner-nav';

export default function LearnerCalendarPage() {
  const { data } = useQuery({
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
    <PortalLayout
      portalTitle="Learner Portal"
      navItems={learnerNav}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Calendar' }]}
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Learning Calendar</h1>
          <p className="mt-1 text-sm text-slate-600">Upcoming deadlines and scheduled learning events (IST).</p>
        </div>
        <a
          href="/api/v1/calendar/export.ics"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Download className="h-4 w-4" />
          Download .ics
        </a>
      </div>

      <div className="mt-6 space-y-3">
        {(data?.events ?? []).length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No upcoming deadlines or calendar events.
          </div>
        ) : (
          data!.events.map((ev) => (
            <div key={ev.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
              <div>
                <span className="text-xs font-medium text-indigo-600">{ev.eventType}</span>
                <h2 className="text-sm font-semibold text-slate-900">{ev.title}</h2>
                {ev.course && <p className="text-xs text-slate-500">{ev.course.title}</p>}
              </div>
              <span className="text-xs font-medium text-slate-700">{formatDateTimeIST(ev.startsAt)}</span>
            </div>
          ))
        )}
      </div>
    </PortalLayout>
  );
}
