import React from 'react';

type Tone = 'mint' | 'peach' | 'amber' | 'lavender' | 'neutral';

const TONE_CLASSES: Record<Tone, { card: string; iconBg: string }> = {
  mint: { card: 'bg-gradient-to-br from-[#F0FDFA] to-white border-teal-200/80', iconBg: 'bg-[#0D9488] text-white' },
  peach: { card: 'bg-gradient-to-br from-[#FFF7ED] to-white border-orange-200/80', iconBg: 'bg-orange-500 text-white' },
  amber: { card: 'bg-gradient-to-br from-[#FFFBEB] to-white border-amber-200/80', iconBg: 'bg-amber-500 text-white' },
  lavender: { card: 'bg-gradient-to-br from-[#F5F3FF] to-white border-violet-200/80', iconBg: 'bg-violet-600 text-white' },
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
    <div
      className={`group rounded-2xl border p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${t.card}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-extrabold tracking-tight text-zinc-900 tabular-nums">{value}</p>
          {subtext && <p className="mt-1.5 text-[13px] text-slate-600">{subtext}</p>}
        </div>
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-xs transition-transform duration-200 group-hover:scale-105 ${t.iconBg}`}
        >
          {icon}
        </span>
      </div>
    </div>
  );
}
