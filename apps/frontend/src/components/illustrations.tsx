import React from 'react';

export function CourseFallbackThumbnail({
  category = 'General',
  title,
  className = 'h-44 w-full',
}: {
  category?: string;
  title?: string;
  className?: string;
}) {
  const slug = category.toLowerCase();
  const palette = slug.includes('python') || slug.includes('program')
    ? { bg: 'from-teal-50 via-emerald-50 to-cyan-50', accent: '#0D9488', badge: 'bg-teal-100 text-teal-800' }
    : slug.includes('web')
      ? { bg: 'from-amber-50 via-orange-50 to-rose-50', accent: '#D97706', badge: 'bg-amber-100 text-amber-800' }
      : slug.includes('data') || slug.includes('sql')
        ? { bg: 'from-violet-50 via-purple-50 to-fuchsia-50', accent: '#7C3AED', badge: 'bg-violet-100 text-violet-800' }
        : { bg: 'from-slate-50 via-teal-50 to-emerald-50', accent: '#0D9488', badge: 'bg-teal-100 text-teal-800' };

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${palette.bg} ${className} flex flex-col justify-between p-5 border-b border-slate-200/80`}
    >
      <svg
        className="pointer-events-none absolute -right-6 -bottom-6 h-36 w-36 opacity-20"
        viewBox="0 0 120 120"
        fill="none"
      >
        <circle cx="60" cy="60" r="48" stroke={palette.accent} strokeWidth="8" strokeDasharray="10 8" />
        <rect x="34" y="34" width="52" height="52" rx="12" fill={palette.accent} fillOpacity="0.25" />
      </svg>
      <span className={`inline-flex w-fit rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${palette.badge}`}>
        {category}
      </span>
      {title && (
        <p className="relative z-10 line-clamp-2 text-sm font-bold text-zinc-900/85">{title}</p>
      )}
    </div>
  );
}

export function HeroLearningIllustration() {
  return (
    <svg viewBox="0 0 480 380" className="w-full h-auto drop-shadow-sm" fill="none" aria-hidden="true">
      <rect x="24" y="28" width="432" height="320" rx="24" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="2" />
      <rect x="24" y="28" width="432" height="44" rx="24" fill="#F0FDFA" />
      <circle cx="52" cy="50" r="6" fill="#0D9488" />
      <circle cx="72" cy="50" r="6" fill="#5EEAD4" />
      <circle cx="92" cy="50" r="6" fill="#CCFBF1" />
      <rect x="52" y="96" width="170" height="16" rx="8" fill="#18181B" fillOpacity="0.85" />
      <rect x="52" y="122" width="130" height="10" rx="5" fill="#64748B" fillOpacity="0.4" />
      <rect x="52" y="152" width="220" height="112" rx="14" fill="#F8FAFC" stroke="#E2E8F0" />
      <polygon points="148,190 148,226 178,208" fill="#0D9488" />
      <rect x="292" y="96" width="136" height="76" rx="14" fill="#F0FDFA" stroke="#99F6E4" />
      <rect x="308" y="114" width="76" height="10" rx="5" fill="#0D9488" />
      <rect x="308" y="134" width="104" height="8" rx="4" fill="#0D9488" fillOpacity="0.35" />
      <rect x="308" y="150" width="84" height="8" rx="4" fill="#0D9488" fillOpacity="0.2" />
      <rect x="292" y="188" width="136" height="76" rx="14" fill="#FFF7ED" stroke="#FED7AA" />
      <rect x="308" y="206" width="64" height="10" rx="5" fill="#D97706" />
      <rect x="308" y="226" width="96" height="8" rx="4" fill="#D97706" fillOpacity="0.3" />
      <rect x="52" y="284" width="376" height="12" rx="6" fill="#E2E8F0" />
      <rect x="52" y="284" width="268" height="12" rx="6" fill="#0D9488" />
    </svg>
  );
}

export function EmptyStateIllustration() {
  return (
    <svg viewBox="0 0 160 120" className="mx-auto h-28 w-36" fill="none" aria-hidden="true">
      <rect x="20" y="20" width="120" height="82" rx="14" fill="#F0FDFA" stroke="#CCFBF1" strokeWidth="2" />
      <rect x="38" y="42" width="84" height="10" rx="5" fill="#0D9488" fillOpacity="0.25" />
      <rect x="38" y="60" width="64" height="8" rx="4" fill="#0D9488" fillOpacity="0.15" />
      <circle cx="122" cy="84" r="16" fill="#FFFFFF" stroke="#0D9488" strokeWidth="2" />
      <path d="M116 84h12M122 78v12" stroke="#0D9488" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function LockedLessonIllustration() {
  return (
    <svg viewBox="0 0 140 120" className="mx-auto h-24 w-28" fill="none" aria-hidden="true">
      <circle cx="70" cy="60" r="46" fill="#FFFBEB" stroke="#FDE68A" strokeWidth="2" />
      <rect x="48" y="54" width="44" height="34" rx="8" fill="#FFFFFF" stroke="#D97706" strokeWidth="2.5" />
      <path d="M56 54V45a14 14 0 0 1 28 0v9" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="70" cy="71" r="4" fill="#D97706" />
    </svg>
  );
}
