import React from 'react';

export function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-5 w-24 rounded-full bg-slate-200" />
        <div className="h-4 w-14 rounded bg-slate-100" />
      </div>
      <div className="mt-4 h-5 w-3/4 rounded bg-slate-200" />
      <div className="mt-2 h-4 w-full rounded bg-slate-100" />
      <div className="mt-1.5 h-4 w-2/3 rounded bg-slate-100" />
      <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
        <div className="h-4 w-16 rounded bg-slate-100" />
        <div className="h-8 w-24 rounded-lg bg-teal-100" />
      </div>
    </div>
  );
}

export function SkeletonTable({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white animate-pulse">
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
        <div className="h-4 w-48 rounded bg-slate-200" />
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="grid gap-4 px-5 py-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }).map((__, c) => (
              <div key={c} className="h-4 rounded bg-slate-100" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkeletonChart() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 animate-pulse">
      <div className="h-5 w-44 rounded bg-slate-200" />
      <div className="mt-6 flex h-52 items-end gap-4">
        {[40, 75, 55, 90, 65].map((h, i) => (
          <div key={i} className="flex-1 rounded-t-lg bg-teal-100" style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
  );
}

export function SkeletonLesson() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 animate-pulse space-y-5">
      <div className="h-4 w-32 rounded bg-teal-100" />
      <div className="h-8 w-2/3 rounded bg-slate-200" />
      <div className="aspect-video w-full rounded-xl bg-slate-100" />
      <div className="space-y-2.5">
        <div className="h-4 w-full rounded bg-slate-100" />
        <div className="h-4 w-5/6 rounded bg-slate-100" />
        <div className="h-4 w-4/6 rounded bg-slate-100" />
      </div>
    </div>
  );
}
