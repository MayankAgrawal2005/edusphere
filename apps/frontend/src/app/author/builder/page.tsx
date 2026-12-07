'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Eye, FileText, FolderPlus, PlayCircle, Plus, Send } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { MarkdownContent } from '@/components/ui/MarkdownContent';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { FileUploader } from '@/components/ui/FileUploader';

interface BuilderCourse {
  id: string;
  title: string;
  status: string;
  topics: Array<{
    id: string;
    title: string;
    orderIndex: number;
    lessons: Array<{
      id: string;
      title: string;
      type: 'TEXT' | 'VIDEO' | 'RESOURCE';
      contentMarkdown?: string | null;
      videoUrl?: string | null;
      durationSeconds: number;
      isMandatory: boolean;
      isSequential: boolean;
    }>;
  }>;
}

function CourseBuilderInner() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [selectedCourseId, setSelectedCourseId] = useState(searchParams.get('courseId') ?? '');
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  // Add Topic / Lesson forms
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newLessonTopicId, setNewLessonTopicId] = useState('');
  const [newLessonTitle, setNewLessonTitle] = useState('');

  // Active lesson edit fields
  const [editTitle, setEditTitle] = useState('');
  const [editType, setEditType] = useState<'TEXT' | 'VIDEO'>('TEXT');
  const [editMarkdown, setEditMarkdown] = useState('');
  const [editVideoUrl, setEditVideoUrl] = useState('');
  const [editMandatory, setEditMandatory] = useState(true);
  const [editSequential, setEditSequential] = useState(false);

  const { data: coursesData } = useQuery({
    queryKey: ['author-courses'],
    queryFn: () => apiFetch<{ courses: Array<{ id: string; title: string; status: string }> }>('/courses?scope=author'),
  });

  const activeCourseId = selectedCourseId || coursesData?.courses[0]?.id || '';

  const { data: detailData } = useQuery({
    queryKey: ['author-builder-detail', activeCourseId],
    queryFn: () => apiFetch<{ course: BuilderCourse }>(`/courses/${activeCourseId}`),
    enabled: !!activeCourseId,
  });

  const selectLesson = (l: BuilderCourse['topics'][0]['lessons'][0]) => {
    setSelectedLessonId(l.id);
    setEditTitle(l.title);
    setEditType(l.type === 'VIDEO' ? 'VIDEO' : 'TEXT');
    setEditMarkdown(l.contentMarkdown ?? '');
    setEditVideoUrl(l.videoUrl ?? '');
    setEditMandatory(l.isMandatory);
    setEditSequential(l.isSequential);
  };

  const addTopicMutation = useMutation({
    mutationFn: () =>
      apiFetch('/topics', {
        method: 'POST',
        body: JSON.stringify({
          courseId: activeCourseId,
          title: newTopicTitle,
          orderIndex: (detailData?.course.topics.length ?? 0) + 1,
        }),
      }),
    onSuccess: () => {
      toast.success('Topic added.');
      setNewTopicTitle('');
      void queryClient.invalidateQueries({ queryKey: ['author-builder-detail', activeCourseId] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to add topic.'),
  });

  const addLessonMutation = useMutation({
    mutationFn: () =>
      apiFetch('/lessons', {
        method: 'POST',
        body: JSON.stringify({
          topicId: newLessonTopicId || detailData?.course.topics[0]?.id,
          title: newLessonTitle,
          slug: newLessonTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          type: 'TEXT',
          contentMarkdown: `# ${newLessonTitle}\n\nAdd your structured lesson content here.`,
          orderIndex: 1,
        }),
      }),
    onSuccess: () => {
      toast.success('Lesson added.');
      setNewLessonTitle('');
      void queryClient.invalidateQueries({ queryKey: ['author-builder-detail', activeCourseId] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to add lesson.'),
  });

  const saveLessonMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>(`/lessons/${selectedLessonId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle,
          type: editType,
          contentMarkdown: editMarkdown,
          videoProvider: editType === 'VIDEO' ? 'youtube' : undefined,
          videoUrl: editType === 'VIDEO' ? editVideoUrl : undefined,
          isMandatory: editMandatory,
          isSequential: editSequential,
        }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['author-builder-detail', activeCourseId] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to save lesson.'),
  });

  const submitReviewMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>(`/courses/${activeCourseId}/submit-review`, { method: 'POST' }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['author-builder-detail', activeCourseId] });
      void queryClient.invalidateQueries({ queryKey: ['author-courses'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Submission failed.'),
  });

  const attachResourceMutation = useMutation({
    mutationFn: ({ lessonId, title, fileAssetId }: { lessonId: string; title: string; fileAssetId: string }) =>
      apiFetch<{ message: string }>(`/lessons/${lessonId}/resources`, {
        method: 'POST',
        body: JSON.stringify({ title, fileAssetId }),
      }),
    onSuccess: (res) => toast.success(res.message),
  });

  const course = detailData?.course;

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'Course Builder' }]}
    >
      <PageHeader
        title="Three-Panel Course Builder"
        description="Edit curriculum topics, Markdown & video lessons, and learning resources."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                setSelectedLessonId(null);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold"
            >
              {(coursesData?.courses ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            {course && ['DRAFT', 'CHANGES_REQUESTED'].includes(course.status) && (
              <LoadingButton
                size="sm"
                loading={submitReviewMutation.isPending}
                loadingText="Submitting Course..."
                onClick={() => submitReviewMutation.mutate()}
              >
                <Send className="h-3.5 w-3.5" />
                Submit for Review
              </LoadingButton>
            )}
          </div>
        }
      />

      {course && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Curriculum Tree */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-900">Curriculum Tree</h2>
              <StatusBadge status={course.status} />
            </div>

            <div className="space-y-3">
              {course.topics.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs font-bold text-zinc-900">{t.title}</p>
                  <div className="mt-2 space-y-1">
                    {t.lessons.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => selectLesson(l)}
                        className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium ${
                          selectedLessonId === l.id
                            ? 'bg-[#0D9488] text-white'
                            : 'text-slate-700 hover:bg-[#F0FDFA]'
                        }`}
                      >
                        {l.type === 'VIDEO' ? <PlayCircle className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                        <span className="truncate">{l.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Add Topic */}
            <div className="border-t border-slate-100 pt-3 space-y-2">
              <div className="flex gap-2">
                <input
                  value={newTopicTitle}
                  onChange={(e) => setNewTopicTitle(e.target.value)}
                  placeholder="New topic title..."
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => newTopicTitle.trim() && addTopicMutation.mutate()}
                  className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                </button>
              </div>
              {course.topics.length > 0 && (
                <div className="flex gap-2">
                  <select
                    value={newLessonTopicId || course.topics[0].id}
                    onChange={(e) => setNewLessonTopicId(e.target.value)}
                    className="w-28 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  >
                    {course.topics.map((t) => (
                      <option key={t.id} value={t.id}>{t.title}</option>
                    ))}
                  </select>
                  <input
                    value={newLessonTitle}
                    onChange={(e) => setNewLessonTitle(e.target.value)}
                    placeholder="New lesson title..."
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => newLessonTitle.trim() && addLessonMutation.mutate()}
                    className="rounded-lg bg-[#0D9488] px-2.5 py-1.5 text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Center: Lesson Editor */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 space-y-4">
            {!selectedLessonId ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Select a lesson from the curriculum tree to edit its content.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-zinc-900">Lesson Editor</h2>
                  <button
                    type="button"
                    onClick={() => setPreviewMode(!previewMode)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {previewMode ? 'Edit Markdown' : 'Preview'}
                  </button>
                </div>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold"
                />
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as 'TEXT' | 'VIDEO')}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                >
                  <option value="TEXT">Text / Markdown Lesson</option>
                  <option value="VIDEO">Video Lesson</option>
                </select>
                {editType === 'VIDEO' && (
                  <input
                    value={editVideoUrl}
                    onChange={(e) => setEditVideoUrl(e.target.value)}
                    placeholder="YouTube URL"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                )}
                {previewMode ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <MarkdownContent content={editMarkdown} />
                  </div>
                ) : (
                  <textarea
                    rows={10}
                    value={editMarkdown}
                    onChange={(e) => setEditMarkdown(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
                  />
                )}
                <LoadingButton
                  type="button"
                  loading={saveLessonMutation.isPending}
                  loadingText="Saving Changes..."
                  onClick={() => saveLessonMutation.mutate()}
                >
                  Save Changes
                </LoadingButton>
              </>
            )}
          </div>

          {/* Right: Settings & Resources */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-3 space-y-4">
            <h2 className="text-sm font-bold text-zinc-900">Lesson Settings</h2>
            {selectedLessonId ? (
              <>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input type="checkbox" checked={editMandatory} onChange={(e) => setEditMandatory(e.target.checked)} />
                  Mandatory for Certificate
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input type="checkbox" checked={editSequential} onChange={(e) => setEditSequential(e.target.checked)} />
                  Sequential Unlocking
                </label>
                <div className="border-t border-slate-100 pt-4">
                  <p className="mb-2 text-xs font-bold text-zinc-900">Attach PDF / Study Resource</p>
                  <FileUploader
                    purpose="resource"
                    onUploaded={(a) =>
                      attachResourceMutation.mutate({
                        lessonId: selectedLessonId,
                        title: a.originalName,
                        fileAssetId: a.id,
                      })
                    }
                  />
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">Select a lesson to configure completion rules and attach PDF resources.</p>
            )}
          </div>
        </div>
      )}
    </PortalShell>
  );
}

export default function AuthorBuilderPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-slate-500">Loading builder...</div>}>
      <CourseBuilderInner />
    </Suspense>
  );
}
