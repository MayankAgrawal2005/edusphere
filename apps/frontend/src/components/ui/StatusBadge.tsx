import React from 'react';

const STATUS_MAP: Record<string, string> = {
  PUBLISHED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ACTIVE: 'bg-teal-50 text-teal-700 border-teal-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  GRADED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CAPTURED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SUCCESS: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ACTIVATED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  VALID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  IN_REVIEW: 'bg-amber-50 text-amber-700 border-amber-200',
  UNDER_REVIEW: 'bg-amber-50 text-amber-700 border-amber-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  SUBMITTED: 'bg-sky-50 text-sky-700 border-sky-200',
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  CHANGES_REQUESTED: 'bg-orange-50 text-orange-700 border-orange-200',
  ARCHIVED: 'bg-slate-100 text-slate-600 border-slate-200',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
  EXPIRED: 'bg-rose-50 text-rose-700 border-rose-200',
  INACTIVE: 'bg-rose-50 text-rose-700 border-rose-200',
  REVOKED: 'bg-rose-50 text-rose-700 border-rose-200',
  AT_RISK: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const key = status.toUpperCase().replace(/\s+/g, '_');
  const style = STATUS_MAP[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  const display = label || status.replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${style}`}
    >
      {display.toLowerCase()}
    </span>
  );
}
