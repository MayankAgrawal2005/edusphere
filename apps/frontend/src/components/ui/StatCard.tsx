import React from 'react';

type Tone = 'mint' | 'peach' | 'amber' | 'lavender' | 'neutral';

const TONE_CLASSES: Record<Tone, { card: string; iconBg: string }> = {
  mint: { card: 'bg-[#F0FDFA] border-teal-200/80', iconBg: 'bg-teal-600 text-white' },
  peach: { card: 'bg-[#FFF7ED] border-orange-200/80', iconBg: 'bg-orange-500 text-white' },
  amber: { card: 'bg-[#FFFBEB] border-amber-200/80', iconBg: 'bg-amber-500 text-white' },
  lavender: { card: 'bg-[#F5F3FF] border-violet-200/80', iconBg: 'bg-violet-600 text-white' },
  neutral: { card: 'bg-white border-slate-200', iconBg: 'bg-zinc-900 text-white' },
};

export function StatCard({
  label,
  value,
  subtext,
  icon,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  tone?: Tone;
}) {
  const t = TONE_CLASSES[tone];
  return (
    <div className={`rounded-2xl border p-5 shadow-xs transition-all hover:shadow-sm ${t.card}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">{value}</p>
          {subtext && <p className="mt-1 text-xs text-slate-600">{subtext}</p>}
        </div>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs ${t.iconBg}`}>
          {icon}
        </span>
      </div>
    </div>
  );
}
