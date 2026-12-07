import React from 'react';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 border-b border-slate-200/70 pb-5 sm:flex-row sm:items-center animate-fade-in-up">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-[32px] sm:leading-tight">
          {title}
        </h1>
        {description && <p className="mt-1.5 text-[15px] text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}
