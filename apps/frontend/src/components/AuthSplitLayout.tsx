import React from 'react';
import Link from 'next/link';
import { CheckCircle2, GraduationCap } from 'lucide-react';
import { HeroLearningIllustration } from './illustrations';

export function AuthSplitLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen grid-cols-1 bg-[#F8FAFC] lg:grid-cols-12">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:col-span-6 lg:px-16 bg-white">
        <div className="mx-auto w-full max-w-md">
          <Link href="/" className="inline-flex items-center gap-2.5 text-zinc-900">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0D9488] text-white shadow-xs">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="text-xl font-bold tracking-tight">EduSphere</span>
          </Link>

          <h1 className="mt-8 text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>

          <div className="mt-6">{children}</div>
        </div>
      </div>

      <div className="hidden lg:col-span-6 lg:flex lg:flex-col lg:justify-center lg:bg-gradient-to-br lg:from-[#F0FDFA] lg:via-white lg:to-[#F5F3FF] lg:p-14 border-l border-slate-200">
        <div className="mx-auto max-w-lg">
          <HeroLearningIllustration />
          <div className="mt-8 space-y-3">
            <h2 className="text-xl font-bold text-zinc-900">
              A focused workspace for structured learning and evaluation.
            </h2>
            <div className="space-y-2 text-sm text-slate-600">
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                Sequential lessons with persistent progress tracking
              </p>
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                Deterministic grading & transparent rubric feedback
              </p>
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                Verifiable A4 PDF certificates with QR codes
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
