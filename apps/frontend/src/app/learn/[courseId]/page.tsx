'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, FileText, GraduationCap, Lock, PlayCircle } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';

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
    contentMarkdown?: string | null;
    videoProvider?: string | null;
    videoUrl?: string | null;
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

  const { data, isLoading, error } = useQuery({
    queryKey: ['course-player', courseId],
    queryFn: () => apiFetch<PlayerCourseData>(`/progress/courses/${courseId}`),
  });

  const flatLessons = data?.course.topics.flatMap((t) => t.lessons) ?? [];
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
    return <div className="p-10 text-center text-sm text-slate-500">Loading course player...</div>;
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <p className="text-sm font-medium text-red-700">
          {error instanceof Error ? error.message : 'Unable to load course player.'}
        </p>
        <Link href="/learner" className="mt-4 inline-block text-sm text-indigo-600 hover:underline">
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

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Curriculum Sidebar */}
      <aside className="w-full border-b border-slate-200 bg-white lg:w-80 lg:border-r lg:border-b-0">
        <div className="border-b border-slate-200 p-4">
          <Link href="/learner" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-indigo-600">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to My Learning
          </Link>
          <h1 className="mt-2 text-base font-bold text-slate-900">{data.course.title}</h1>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Progress</span>
            <span className="font-semibold text-indigo-600">{data.enrollment.progressPercentage}%</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-600"
              style={{ width: `${Number(data.enrollment.progressPercentage)}%` }}
            />
          </div>
        </div>

        <div className="max-h-[calc(100vh-140px)] overflow-y-auto p-3 space-y-4">
          {data.course.topics.map((topic) => (
            <div key={topic.id}>
              <p className="px-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                {topic.title}
              </p>
              <div className="mt-1.5 space-y-1">
                {topic.lessons.map((lesson) => {
                  const isDone = completedSet.has(lesson.id);
                  const isActive = lesson.id === activeLessonId;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => setActiveLessonId(lesson.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                        isActive
                          ? 'bg-indigo-50 font-medium text-indigo-700'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {isDone ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        ) : lesson.type === 'VIDEO' ? (
                          <PlayCircle className="h-4 w-4 shrink-0 text-slate-400" />
                        ) : (
                          <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <span className="truncate">{lesson.title}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {data.course.assessments.length > 0 && (
            <div className="border-t border-slate-200 pt-3">
              <p className="px-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Assessments
              </p>
              <div className="mt-1.5 space-y-1">
                {data.course.assessments.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    disabled={startAssessment.isPending}
                    onClick={() => startAssessment.mutate(a.id)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-indigo-700 hover:bg-indigo-50"
                  >
                    <GraduationCap className="h-4 w-4 shrink-0" />
                    <span className="truncate">{a.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {data.course.assignments.length > 0 && (
            <div className="border-t border-slate-200 pt-3">
              <p className="px-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Assignments
              </p>
              <Link
                href="/learner/assignments"
                className="mt-1.5 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                <span>View & Submit Assignments</span>
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Main Lesson Content */}
      <main className="flex-1 p-6 lg:p-10">
        {lessonLoading ? (
          <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ) : lessonError ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
            <Lock className="mx-auto h-10 w-10 text-amber-600" />
            <h2 className="mt-3 text-lg font-semibold text-slate-900">Lesson Locked</h2>
            <p className="mt-1 text-sm text-slate-700">
              {lessonError instanceof Error
                ? lessonError.message
                : 'Complete the previous required lesson to unlock this lesson.'}
            </p>
          </div>
        ) : lessonData ? (
          <div className="mx-auto max-w-4xl space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
              <h2 className="text-2xl font-bold text-slate-900">{lessonData.lesson.title}</h2>

              {embedUrl && (
                <div className="mt-6 aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                  <iframe
                    src={embedUrl}
                    title={lessonData.lesson.title}
                    className="h-full w-full"
                    allowFullScreen
                  />
                </div>
              )}

              {lessonData.lesson.contentMarkdown && (
                <div className="mt-6 whitespace-pre-wrap rounded-xl bg-slate-50 p-5 text-sm leading-relaxed text-slate-800">
                  {lessonData.lesson.contentMarkdown}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={activeIndex <= 0}
                    onClick={() => setActiveLessonId(flatLessons[activeIndex - 1].id)}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={activeIndex >= flatLessons.length - 1}
                    onClick={() => setActiveLessonId(flatLessons[activeIndex + 1].id)}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>

                <button
                  type="button"
                  disabled={markComplete.isPending || completedSet.has(lessonData.lesson.id)}
                  onClick={() => markComplete.mutate(lessonData.lesson.id)}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {completedSet.has(lessonData.lesson.id) ? 'Completed' : 'Mark as Complete'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
