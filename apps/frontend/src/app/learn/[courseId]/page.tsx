'use client';

import React, { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileText,
  GraduationCap,
  Lock,
  PlayCircle,
} from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { MarkdownContent } from '@/components/ui/MarkdownContent';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SkeletonLesson } from '@/components/ui/Skeleton';
import { LockedLessonIllustration } from '@/components/illustrations';

interface PlayerCourseData {
  enrollment: {
    id: string;
    progressPercentage: string;
    lastLessonId?: string | null;
    lessonProgress: Array<{ lessonId: string; isCompleted: boolean }>;
  };
  course: {
    id: string;
    title: string;
    topics: Array<{
      id: string;
      title: string;
      lessons: Array<{
        id: string;
        title: string;
        type: string;
        durationSeconds: number;
        isSequential: boolean;
      }>;
    }>;
    assessments: Array<{ id: string; title: string; timeLimitMinutes: number; maxAttempts: number }>;
    assignments: Array<{ id: string; title: string; maxMarks: string }>;
  };
}

interface LessonDetailData {
  lesson: {
    id: string;
    title: string;
    type: string;
    durationSeconds: number;
    contentMarkdown?: string | null;
    videoProvider?: string | null;
    videoUrl?: string | null;
    resources: Array<{ id: string; title: string; fileAssetId?: string | null; externalUrl?: string | null }>;
  };
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const v = parsed.searchParams.get('v');
    if (v) return `https://www.youtube.com/embed/${v}`;
    if (parsed.hostname.includes('youtu.be')) {
      return `https://www.youtube.com/embed/${parsed.pathname.slice(1)}`;
    }
    return url;
  } catch {
    return null;
  }
}

export default function CoursePlayerPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [openTopics, setOpenTopics] = useState<Record<string, boolean>>({});

  const { data, isLoading, error } = useQuery({
    queryKey: ['course-player', courseId],
    queryFn: () => apiFetch<PlayerCourseData>(`/progress/courses/${courseId}`),
  });

  const flatLessons = useMemo(
    () => data?.course.topics.flatMap((t) => t.lessons) ?? [],
    [data]
  );
  const completedSet = new Set(
    (data?.enrollment.lessonProgress ?? []).filter((p) => p.isCompleted).map((p) => p.lessonId)
  );

  useEffect(() => {
    if (!activeLessonId && data && flatLessons.length > 0) {
      setActiveLessonId(data.enrollment.lastLessonId || flatLessons[0].id);
    }
  }, [activeLessonId, data, flatLessons]);

  const {
    data: lessonData,
    isLoading: lessonLoading,
    error: lessonError,
  } = useQuery({
    queryKey: ['lesson-content', courseId, activeLessonId],
    queryFn: () => apiFetch<LessonDetailData>(`/progress/courses/${courseId}/lessons/${activeLessonId}`),
    enabled: !!activeLessonId,
    retry: false,
  });

  const markComplete = useMutation({
    mutationFn: (lessonId: string) =>
      apiFetch<{ progressPercentage: number; message: string }>(
        `/progress/lessons/${lessonId}/complete`,
        { method: 'POST' }
      ),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['course-player', courseId] });
      void queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Could not save progress.');
    },
  });

  const startAssessment = useMutation({
    mutationFn: (assessmentId: string) =>
      apiFetch<{ attempt: { id: string } }>(`/assessments/${assessmentId}/attempts`, {
        method: 'POST',
      }),
    onSuccess: (res, assessmentId) => {
      router.push(`/assessments/${assessmentId}/attempt/${res.attempt.id}`);
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.code === 'ACTIVE_ATTEMPT_EXISTS' && err.details?.attemptId) {
        toast.info(err.message);
        const assessmentId = data?.course.assessments[0]?.id ?? '';
        router.push(`/assessments/${assessmentId}/attempt/${err.details.attemptId}`);
        return;
      }
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to start assessment.');
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl p-8">
        <SkeletonLesson />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <p className="text-sm font-medium text-rose-700">
          {error instanceof Error ? error.message : 'Unable to load course player.'}
        </p>
        <Link href="/learner/courses" className="mt-4 inline-block text-sm font-semibold text-[#0D9488] hover:underline">
          Back to My Learning
        </Link>
      </div>
    );
  }

  const activeIndex = flatLessons.findIndex((l) => l.id === activeLessonId);
  const embedUrl =
    lessonData?.lesson.videoProvider === 'youtube' && lessonData.lesson.videoUrl
      ? getYouTubeEmbedUrl(lessonData.lesson.videoUrl)
      : null;

  const firstIncompleteLesson = flatLessons.find((l) => !completedSet.has(l.id));

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] lg:flex-row">
      {/* Left Curriculum Sidebar */}
      <aside className="w-full border-b border-slate-200 bg-white lg:w-80 lg:border-r lg:border-b-0 lg:sticky lg:top-0 lg:h-screen lg:flex lg:flex-col">
        <div className="border-b border-slate-200 p-5">
          <Link href="/learner/courses" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to My Learning
          </Link>
          <h1 className="mt-2.5 text-base font-bold text-zinc-900">{data.course.title}</h1>
          <p className="mt-1 text-xs text-slate-500">
            {completedSet.size} of {flatLessons.length} lessons completed
          </p>
          <div className="mt-2.5">
            <ProgressBar value={Number(data.enrollment.progressPercentage)} showLabel />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {data.course.topics.map((topic, tIdx) => {
            const isOpen = openTopics[topic.id] ?? true;
            return (
              <div key={topic.id} className="rounded-xl border border-slate-200/80 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenTopics((m) => ({ ...m, [topic.id]: !isOpen }))}
                  className="flex w-full items-center justify-between bg-slate-50 px-3 py-2.5 text-left text-xs font-bold text-zinc-900"
                >
                  <span className="truncate">{tIdx + 1}. {topic.title}</span>
                  {isOpen ? <ChevronUp className="h-3.5 w-3.5 shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
                </button>
                {isOpen && (
                  <div className="divide-y divide-slate-100 bg-white">
                    {topic.lessons.map((lesson) => {
                      const idx = flatLessons.findIndex((fl) => fl.id === lesson.id);
                      const prevDone = idx === 0 || completedSet.has(flatLessons[idx - 1].id);
                      const isLocked = lesson.isSequential && !prevDone && !completedSet.has(lesson.id);
                      const isDone = completedSet.has(lesson.id);
                      const isActive = lesson.id === activeLessonId;
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => setActiveLessonId(lesson.id)}
                          className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors ${
                            isActive
                              ? 'bg-[#0D9488] font-semibold text-white'
                              : isLocked
                                ? 'text-slate-400 hover:bg-slate-50'
                                : 'text-slate-700 hover:bg-[#F0FDFA]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {isDone ? (
                              <CheckCircle2 className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-emerald-600'}`} />
                            ) : isLocked ? (
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                            ) : lesson.type === 'VIDEO' ? (
                              <PlayCircle className="h-4 w-4 shrink-0" />
                            ) : (
                              <FileText className="h-4 w-4 shrink-0" />
                            )}
                            <span className="truncate">{lesson.title}</span>
                          </span>
                          <span className={`shrink-0 text-[10px] ${isActive ? 'text-teal-100' : 'text-slate-400'}`}>
                            {Math.ceil(lesson.durationSeconds / 60)}m
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {data.course.assessments.length > 0 && (
            <div className="border-t border-slate-200 pt-3">
              <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Assessments</p>
              <div className="mt-1.5 space-y-1">
                {data.course.assessments.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    disabled={startAssessment.isPending}
                    onClick={() => startAssessment.mutate(a.id)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#0D9488] hover:bg-[#F0FDFA]"
                  >
                    <GraduationCap className="h-4 w-4 shrink-0" />
                    <span className="truncate">{startAssessment.isPending ? 'Preparing Assessment...' : a.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {data.course.assignments.length > 0 && (
            <div className="border-t border-slate-200 pt-3">
              <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Assignments</p>
              <Link
                href="/learner/assignments"
                className="mt-1.5 flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-zinc-900 hover:bg-[#F0FDFA]"
              >
                <FileText className="h-4 w-4 shrink-0 text-[#0D9488]" />
                <span>View & Submit Assignments</span>
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Main Lesson Content */}
      <main className="flex-1 p-5 sm:p-8 lg:p-10">
        {lessonLoading ? (
          <div className="mx-auto max-w-3xl">
            <SkeletonLesson />
          </div>
        ) : lessonError ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm">
            <LockedLessonIllustration />
            <h2 className="mt-4 text-xl font-bold text-zinc-900">Lesson Locked</h2>
            <p className="mt-2 text-sm text-slate-600">
              {lessonError instanceof Error
                ? lessonError.message
                : 'Complete the previous required lesson to unlock this lesson.'}
            </p>
            {firstIncompleteLesson && (
              <button
                type="button"
                onClick={() => setActiveLessonId(firstIncompleteLesson.id)}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E]"
              >
                Continue Required Lesson: {firstIncompleteLesson.title}
              </button>
            )}
          </div>
        ) : lessonData ? (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="rounded-full bg-[#F0FDFA] px-3 py-1 font-semibold text-[#0D9488]">
                  Lesson {activeIndex + 1} of {flatLessons.length}
                </span>
                <span className="flex items-center gap-1 font-medium">
                  <Clock className="h-3.5 w-3.5" />
                  {Math.ceil(lessonData.lesson.durationSeconds / 60)} min read/watch
                </span>
              </div>

              <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
                {lessonData.lesson.title}
              </h2>

              {embedUrl && (
                <div className="mt-6 aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-zinc-900 shadow-sm">
                  <iframe
                    src={embedUrl}
                    title={lessonData.lesson.title}
                    className="h-full w-full"
                    allowFullScreen
                  />
                </div>
              )}

              {lessonData.lesson.contentMarkdown && (
                <div className="mt-6 border-t border-slate-100 pt-6">
                  <MarkdownContent content={lessonData.lesson.contentMarkdown} />
                </div>
              )}

              {lessonData.lesson.resources?.length > 0 && (
                <div className="mt-6 rounded-2xl border border-teal-100 bg-[#F0FDFA] p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                    Downloadable Resources
                  </p>
                  <div className="mt-2 space-y-2">
                    {lessonData.lesson.resources.map((r) => (
                      <a
                        key={r.id}
                        href={r.externalUrl || `/api/v1/uploads/${r.fileAssetId}/signed-url`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-zinc-900 border border-teal-200/60 hover:border-[#0D9488]"
                      >
                        <span>{r.title}</span>
                        <Download className="h-3.5 w-3.5 text-[#0D9488]" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={activeIndex <= 0}
                    onClick={() => setActiveLessonId(flatLessons[activeIndex - 1].id)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-slate-50 disabled:opacity-40"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    disabled={activeIndex >= flatLessons.length - 1}
                    onClick={() => setActiveLessonId(flatLessons[activeIndex + 1].id)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next →
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <LoadingButton
                    type="button"
                    loading={markComplete.isPending}
                    loadingText="Marking as Complete..."
                    disabled={completedSet.has(lessonData.lesson.id)}
                    onClick={() => markComplete.mutate(lessonData.lesson.id)}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {completedSet.has(lessonData.lesson.id) ? 'Completed' : 'Mark as Complete'}
                  </LoadingButton>

                  {completedSet.has(lessonData.lesson.id) && activeIndex < flatLessons.length - 1 && (
                    <button
                      type="button"
                      onClick={() => setActiveLessonId(flatLessons[activeIndex + 1].id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
                    >
                      Continue to Next Lesson
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
