import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, BookOpen, Clock, User } from 'lucide-react';
import { formatPaiseToINR } from '@edusphere/shared';
import { CourseFallbackThumbnail } from '../illustrations';

export interface CourseCardData {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  thumbnailUrl?: string | null;
  difficulty: string;
  durationMinutes: number;
  isFree: boolean;
  pricePaise: number;
  category?: { name: string };
  author?: { fullName: string };
  _count?: { topics?: number; enrollments?: number };
}

export function CourseCard({ course }: { course: CourseCardData }) {
  return (
    <Link
      href={`/courses/${course.slug}`}
      className="group card-interactive flex flex-col overflow-hidden rounded-2xl"
    >
      <div className="relative h-48 w-full overflow-hidden bg-slate-100">
        {course.thumbnailUrl ? (
          <img
            src={course.thumbnailUrl}
            alt={course.title}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <CourseFallbackThumbnail
            category={course.category?.name || 'Course'}
            title={course.title}
            className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        )}
        <div className="absolute top-3 right-3 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-[#0D9488] shadow-sm backdrop-blur-xs">
          {course.isFree ? 'Free' : formatPaiseToINR(course.pricePaise)}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 text-xs font-semibold text-[#0D9488]">
              {course.category?.name ?? 'Course'}
            </span>
            <span className="text-xs font-semibold text-slate-500 capitalize">
              {course.difficulty.toLowerCase()}
            </span>
          </div>
          <h3 className="mt-3 text-[17px] font-bold leading-snug text-zinc-900 group-hover:text-[#0D9488] transition-colors">
            {course.title}
          </h3>
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">{course.shortDescription}</p>
        </div>

        <div className="mt-5 border-t border-slate-100 pt-3.5">
          {course.author && (
            <p className="mb-2.5 flex items-center gap-1.5 text-[13px] font-medium text-slate-600">
              <User className="h-3.5 w-3.5 text-slate-400" />
              {course.author.fullName}
            </p>
          )}
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-3 text-[13px] text-slate-500 tabular-nums">
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {Math.max(1, Math.round(course.durationMinutes / 60))}h
              </span>
              {course._count?.topics !== undefined && (
                <span className="flex items-center gap-1">
                  <BookOpen className="h-3.5 w-3.5" />
                  {course._count.topics} modules
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0D9488] transition-transform duration-200 group-hover:translate-x-0.5">
              View Course <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
