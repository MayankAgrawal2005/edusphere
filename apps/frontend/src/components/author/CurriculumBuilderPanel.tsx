'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  FileText,
  Paperclip,
  Plus,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { MarkdownContent } from '@/components/ui/MarkdownContent';
import { FileUploader } from '@/components/ui/FileUploader';
import { SkeletonCard } from '@/components/ui/Skeleton';

export interface LessonItem {
  id: string;
  title: string;
  slug: string;
  type: 'TEXT' | 'VIDEO' | 'RESOURCE';
  contentMarkdown?: string | null;
  videoProvider?: string | null;
  videoUrl?: string | null;
  videoAssetId?: string | null;
  durationSeconds: number;
  orderIndex: number;
  isMandatory: boolean;
  isSequential: boolean;
  resources?: Array<{ id: string; title: string; externalUrl?: string | null; fileAssetId?: string | null }>;
}

export interface TopicItem {
  id: string;
  title: string;
  description?: string | null;
  orderIndex: number;
  lessons: LessonItem[];
}

interface CurriculumBuilderPanelProps {
  courseId: string;
  onAfterChange?: () => void;
}

function getYouTubeEmbedUrl(url: string) {
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
  return match ? `https://www.youtube.com/embed/${match[1]}` : null;
}

export function CurriculumBuilderPanel({ courseId, onAfterChange }: CurriculumBuilderPanelProps) {
  const queryClient = useQueryClient();
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicDesc, setNewTopicDesc] = useState('');
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editTopicTitle, setEditTopicTitle] = useState('');

  // Lesson form state
  const [activeTopicForLesson, setActiveTopicForLesson] = useState<string | null>(null);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonType, setLessonType] = useState<'TEXT' | 'VIDEO' | 'RESOURCE'>('TEXT');
  const [lessonMarkdown, setLessonMarkdown] = useState('# Lesson Overview\n\nWrite structured Markdown content here.');
  const [mdTab, setMdTab] = useState<'write' | 'preview'>('write');
  const [videoProvider, setVideoProvider] = useState<'youtube' | 'supabase'>('youtube');
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');
  const [videoAssetId, setVideoAssetId] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [isMandatory, setIsMandatory] = useState(true);
  const [isSequential, setIsSequential] = useState(false);

  // Resource attachment state
  const [resourceLessonId, setResourceLessonId] = useState<string | null>(null);
  const [resourceTitle, setResourceTitle] = useState('');
  const [resourceExternalUrl, setResourceExternalUrl] = useState('');
  const [resourceFileAssetId, setResourceFileAssetId] = useState('');

  // Preview lesson modal
  const [previewLesson, setPreviewLesson] = useState<LessonItem | null>(null);

  const { data: courseData, isLoading } = useQuery({
    queryKey: ['course-curriculum', courseId],
    queryFn: () =>
      apiFetch<{
        course: {
          id: string;
          title: string;
          topics: TopicItem[];
        };
      }>(`/courses/${courseId}`),
    enabled: !!courseId,
  });

  const topics = courseData?.course.topics ?? [];

  const invalidateCurriculum = async () => {
    await queryClient.invalidateQueries({ queryKey: ['course-curriculum', courseId] });
    await queryClient.invalidateQueries({ queryKey: ['author-courses-builder'] });
    onAfterChange?.();
  };

  const resetLessonForm = () => {
    setActiveTopicForLesson(null);
    setEditingLessonId(null);
    setLessonTitle('');
    setLessonType('TEXT');
    setLessonMarkdown('# Lesson Overview\n\nWrite structured Markdown content here.');
    setMdTab('write');
    setVideoProvider('youtube');
    setLessonVideoUrl('');
    setVideoAssetId('');
    setDurationMinutes(10);
    setIsMandatory(true);
    setIsSequential(false);
  };

  const addTopicMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ topic: TopicItem; message: string }>('/topics', {
        method: 'POST',
        body: JSON.stringify({
          courseId,
          title: newTopicTitle.trim(),
          description: newTopicDesc.trim() || undefined,
          orderIndex: topics.length + 1,
        }),
      }),
    onSuccess: async (res) => {
      toast.success('Topic added.');
      setNewTopicTitle('');
      setNewTopicDesc('');
      setExpandedTopics((prev) => ({ ...prev, [res.topic.id]: true }));
      await invalidateCurriculum();
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to add topic.'),
  });

  const updateTopicMutation = useMutation({
    mutationFn: ({ topicId, title, orderIndex }: { topicId: string; title?: string; orderIndex?: number }) =>
      apiFetch(`/topics/${topicId}`, {
        method: 'PATCH',
        body: JSON.stringify({ title, orderIndex }),
      }),
    onSuccess: async () => {
      setEditingTopicId(null);
      await invalidateCurriculum();
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to update topic.'),
  });

  const deleteTopicMutation = useMutation({
    mutationFn: (topicId: string) => apiFetch(`/topics/${topicId}`, { method: 'DELETE' }),
    onSuccess: async (_res, topicId) => {
      queryClient.setQueryData<{ course: { id: string; title: string; topics: TopicItem[] } }>(
        ['course-curriculum', courseId],
        (prev) =>
          prev
            ? { ...prev, course: { ...prev.course, topics: prev.course.topics.filter((t) => t.id !== topicId) } }
            : prev
      );
      toast.success('Topic deleted.');
      await invalidateCurriculum();
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Cannot delete topic.'),
  });

  const saveLessonMutation = useMutation({
    mutationFn: async () => {
      if (!activeTopicForLesson) throw new Error('Select a topic first.');
      const targetTopic = topics.find((t) => t.id === activeTopicForLesson);
      const slugBase = lessonTitle
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const payload = {
        topicId: activeTopicForLesson,
        title: lessonTitle.trim(),
        slug: `${slugBase || 'lesson'}-${Date.now().toString().slice(-4)}`,
        type: lessonType,
        contentMarkdown: lessonMarkdown,
        videoProvider: lessonType === 'VIDEO' ? videoProvider : undefined,
        videoUrl: lessonType === 'VIDEO' && videoProvider === 'youtube' ? lessonVideoUrl.trim() : undefined,
        videoAssetId: lessonType === 'VIDEO' && videoProvider === 'supabase' ? videoAssetId : undefined,
        durationSeconds: Math.max(60, durationMinutes * 60),
        orderIndex: (targetTopic?.lessons.length ?? 0) + 1,
        isMandatory,
        isSequential,
      };
      if (editingLessonId) {
        return apiFetch(`/lessons/${editingLessonId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/lessons', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      toast.success(editingLessonId ? 'Lesson updated.' : 'Lesson added to module.');
      resetLessonForm();
      await invalidateCurriculum();
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to save lesson.'),
  });

  const duplicateLessonMutation = useMutation({
    mutationFn: ({ topicId, lesson }: { topicId: string; lesson: LessonItem }) => {
      const targetTopic = topics.find((t) => t.id === topicId);
      return apiFetch('/lessons', {
        method: 'POST',
        body: JSON.stringify({
          topicId,
          title: `${lesson.title} (Copy)`,
          slug: `${lesson.slug}-copy-${Date.now().toString().slice(-4)}`,
          type: lesson.type,
          contentMarkdown: lesson.contentMarkdown ?? '',
          videoProvider: lesson.videoProvider ?? undefined,
          videoUrl: lesson.videoUrl ?? undefined,
          videoAssetId: lesson.videoAssetId ?? undefined,
          durationSeconds: lesson.durationSeconds,
          orderIndex: (targetTopic?.lessons.length ?? 0) + 1,
          isMandatory: lesson.isMandatory,
          isSequential: lesson.isSequential,
        }),
      });
    },
    onSuccess: async () => {
      toast.success('Lesson duplicated.');
      await invalidateCurriculum();
    },
  });

  const deleteLessonMutation = useMutation({
    mutationFn: (lessonId: string) => apiFetch(`/lessons/${lessonId}`, { method: 'DELETE' }),
    onSuccess: async (_res, lessonId) => {
      queryClient.setQueryData<{ course: { id: string; title: string; topics: TopicItem[] } }>(
        ['course-curriculum', courseId],
        (prev) =>
          prev
            ? {
                ...prev,
                course: {
                  ...prev.course,
                  topics: prev.course.topics.map((t) => ({
                    ...t,
                    lessons: t.lessons.filter((l) => l.id !== lessonId),
                  })),
                },
              }
            : prev
      );
      toast.success('Lesson removed.');
      await invalidateCurriculum();
    },
  });

  const addResourceMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/lessons/${resourceLessonId}/resources`, {
        method: 'POST',
        body: JSON.stringify({
          title: resourceTitle.trim(),
          fileAssetId: resourceFileAssetId || undefined,
          externalUrl: resourceExternalUrl.trim() || undefined,
        }),
      }),
    onSuccess: async () => {
      toast.success('Downloadable resource attached.');
      setResourceLessonId(null);
      setResourceTitle('');
      setResourceExternalUrl('');
      setResourceFileAssetId('');
      await invalidateCurriculum();
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Failed to attach resource.'),
  });

  const reorderTopic = async (index: number, direction: -1 | 1) => {
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= topics.length) return;
    const current = topics[index];
    const target = topics[swapIdx];
    await Promise.all([
      apiFetch(`/topics/${current.id}`, { method: 'PATCH', body: JSON.stringify({ orderIndex: target.orderIndex }) }),
      apiFetch(`/topics/${target.id}`, { method: 'PATCH', body: JSON.stringify({ orderIndex: current.orderIndex }) }),
    ]);
    await invalidateCurriculum();
  };

  const reorderLesson = async (lessons: LessonItem[], index: number, direction: -1 | 1) => {
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= lessons.length) return;
    const current = lessons[index];
    const target = lessons[swapIdx];
    await Promise.all([
      apiFetch(`/lessons/${current.id}`, { method: 'PATCH', body: JSON.stringify({ orderIndex: target.orderIndex }) }),
      apiFetch(`/lessons/${target.id}`, { method: 'PATCH', body: JSON.stringify({ orderIndex: current.orderIndex }) }),
    ]);
    await invalidateCurriculum();
  };

  const openEditLesson = (topicId: string, l: LessonItem) => {
    setActiveTopicForLesson(topicId);
    setEditingLessonId(l.id);
    setLessonTitle(l.title);
    setLessonType(l.type);
    setLessonMarkdown(l.contentMarkdown ?? '');
    setVideoProvider((l.videoProvider as 'youtube' | 'supabase') || 'youtube');
    setLessonVideoUrl(l.videoUrl ?? '');
    setVideoAssetId(l.videoAssetId ?? '');
    setDurationMinutes(Math.max(1, Math.round(l.durationSeconds / 60)));
    setIsMandatory(l.isMandatory);
    setIsSequential(l.isSequential);
  };

  if (isLoading) return <SkeletonCard />;

  const totalLessons = topics.reduce((sum, t) => sum + t.lessons.length, 0);
  const embedPreview = lessonType === 'VIDEO' && videoProvider === 'youtube' ? getYouTubeEmbedUrl(lessonVideoUrl) : null;

  return (
    <div className="space-y-6">
      {/* Add New Topic Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-base font-bold text-zinc-900">Modules & Topics ({topics.length})</h3>
            <p className="text-xs text-slate-500">
              {totalLessons} total lesson(s) across {topics.length} module(s). Add as many modules and lessons as needed.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <input
            value={newTopicTitle}
            onChange={(e) => setNewTopicTitle(e.target.value)}
            placeholder="e.g., Module 1: Data Analytics Fundamentals"
            className="md:col-span-5 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
          />
          <input
            value={newTopicDesc}
            onChange={(e) => setNewTopicDesc(e.target.value)}
            placeholder="Optional module summary..."
            className="md:col-span-5 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
          />
          <LoadingButton
            type="button"
            className="md:col-span-2"
            disabled={newTopicTitle.trim().length < 2}
            loading={addTopicMutation.isPending}
            loadingText="Adding Topic..."
            onClick={() => addTopicMutation.mutate()}
          >
            <Plus className="h-4 w-4 mr-1" /> Add Topic
          </LoadingButton>
        </div>
      </div>

      {/* Topic List */}
      {topics.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
          No modules yet. Add your first topic above to start building your course curriculum.
        </div>
      ) : (
        <div className="space-y-4">
          {topics.map((topic, tIdx) => {
            const isExpanded = expandedTopics[topic.id] ?? true;
            return (
              <div key={topic.id} className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                {/* Topic Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 px-5 py-3.5 border-b border-slate-200">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setExpandedTopics((prev) => ({ ...prev, [topic.id]: !isExpanded }))}
                      className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"
                    >
                      {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>

                    {editingTopicId === topic.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          value={editTopicTitle}
                          onChange={(e) => setEditTopicTitle(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() => updateTopicMutation.mutate({ topicId: topic.id, title: editTopicTitle })}
                          className="rounded-lg bg-[#0D9488] px-2.5 py-1 text-xs font-semibold text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTopicId(null)}
                          className="text-xs text-slate-500"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div>
                        <p className="text-sm font-bold text-zinc-900">
                          {topic.title}{' '}
                          <span className="ml-1.5 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-[#0D9488]">
                            {topic.lessons.length} lesson(s)
                          </span>
                        </p>
                        {topic.description && <p className="text-xs text-slate-500">{topic.description}</p>}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        resetLessonForm();
                        setActiveTopicForLesson(topic.id);
                        setExpandedTopics((prev) => ({ ...prev, [topic.id]: true }));
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0D9488] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F766E]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Lesson
                    </button>
                    <button
                      type="button"
                      disabled={tIdx === 0}
                      onClick={() => void reorderTopic(tIdx, -1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 disabled:opacity-40"
                      title="Move Topic Up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={tIdx === topics.length - 1}
                      onClick={() => void reorderTopic(tIdx, 1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 disabled:opacity-40"
                      title="Move Topic Down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTopicId(topic.id);
                        setEditTopicTitle(topic.title);
                      }}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-[#0D9488]"
                      title="Edit Topic"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTopicMutation.mutate(topic.id)}
                      className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                      title="Delete Topic"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Lessons inside topic */}
                {isExpanded && (
                  <div className="p-4 space-y-2.5">
                    {topic.lessons.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                        No lessons in this module yet. Click <strong>+ Add Lesson</strong> to create one.
                      </p>
                    ) : (
                      topic.lessons.map((lesson, lIdx) => (
                        <div
                          key={lesson.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 hover:border-teal-200 transition-colors"
                        >
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
                              {lesson.type === 'VIDEO' ? (
                                <Video className="h-4 w-4" />
                              ) : lesson.type === 'RESOURCE' ? (
                                <Paperclip className="h-4 w-4" />
                              ) : (
                                <FileText className="h-4 w-4" />
                              )}
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-zinc-900">
                                {lIdx + 1}. {lesson.title}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                                  {lesson.type}
                                </span>
                                <span>{Math.max(1, Math.round(lesson.durationSeconds / 60))} min</span>
                                <span>· {lesson.isMandatory ? 'Mandatory' : 'Optional'}</span>
                                {lesson.isSequential && <span>· Sequential Lock</span>}
                                {(lesson.resources?.length ?? 0) > 0 && (
                                  <span className="text-[#0D9488] font-medium">
                                    · {lesson.resources!.length} resource(s)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewLesson(lesson)}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:border-[#0D9488]"
                              title="Preview Lesson"
                            >
                              <Eye className="h-3.5 w-3.5 inline mr-1" /> Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => setResourceLessonId(lesson.id)}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:border-[#0D9488]"
                              title="Attach Resource"
                            >
                              <Paperclip className="h-3.5 w-3.5 inline mr-1" /> Resource
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditLesson(topic.id, lesson)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:text-[#0D9488]"
                              title="Edit Lesson"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateLessonMutation.mutate({ topicId: topic.id, lesson })}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:text-[#0D9488]"
                              title="Duplicate Lesson"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={lIdx === 0}
                              onClick={() => void reorderLesson(topic.lessons, lIdx, -1)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 disabled:opacity-40"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={lIdx === topic.lessons.length - 1}
                              onClick={() => void reorderLesson(topic.lessons, lIdx, 1)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 disabled:opacity-40"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteLessonMutation.mutate(lesson.id)}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              title="Delete Lesson"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}

                    {/* Inline Lesson Editor for this Topic */}
                    {activeTopicForLesson === topic.id && (
                      <div className="mt-3 rounded-2xl border-2 border-[#0D9488]/30 bg-teal-50/20 p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-bold text-zinc-900">
                            {editingLessonId ? 'Edit Lesson' : `New Lesson in "${topic.title}"`}
                          </h4>
                          <button type="button" onClick={resetLessonForm} className="text-xs text-slate-500 hover:text-zinc-900">
                            Cancel
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                          <div className="md:col-span-2">
                            <label className="block text-xs font-semibold text-zinc-900">Lesson Title</label>
                            <input
                              value={lessonTitle}
                              onChange={(e) => setLessonTitle(e.target.value)}
                              placeholder="e.g., Lesson 1: Introduction to Data Analytics"
                              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-zinc-900">Lesson Type</label>
                            <select
                              value={lessonType}
                              onChange={(e) => setLessonType(e.target.value as 'TEXT' | 'VIDEO' | 'RESOURCE')}
                              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                            >
                              <option value="TEXT">Text / Markdown</option>
                              <option value="VIDEO">Video Lesson</option>
                              <option value="RESOURCE">Downloadable Resource</option>
                            </select>
                          </div>
                        </div>

                        {lessonType === 'VIDEO' && (
                          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                            <div className="flex gap-3 text-xs">
                              <label className="flex items-center gap-1.5 font-semibold">
                                <input
                                  type="radio"
                                  checked={videoProvider === 'youtube'}
                                  onChange={() => setVideoProvider('youtube')}
                                />
                                YouTube Embed URL
                              </label>
                              <label className="flex items-center gap-1.5 font-semibold">
                                <input
                                  type="radio"
                                  checked={videoProvider === 'supabase'}
                                  onChange={() => setVideoProvider('supabase')}
                                />
                                Protected MP4 Upload
                              </label>
                            </div>
                            {videoProvider === 'youtube' ? (
                              <div className="space-y-3">
                                <input
                                  value={lessonVideoUrl}
                                  onChange={(e) => setLessonVideoUrl(e.target.value)}
                                  placeholder="https://www.youtube.com/watch?v=..."
                                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                                />
                                {embedPreview && (
                                  <div className="aspect-video max-w-md overflow-hidden rounded-xl border border-slate-200">
                                    <iframe src={embedPreview} title="Video Preview" className="h-full w-full" allowFullScreen />
                                  </div>
                                )}
                              </div>
                            ) : (
                              <FileUploader
                                accept="video/mp4"
                                purpose="resource"
                                onUploaded={(asset) => setVideoAssetId(asset.id)}
                              />
                            )}
                          </div>
                        )}

                        {/* Markdown Editor with Preview */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs font-semibold text-zinc-900">Lesson Content (Markdown)</label>
                            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                              <button
                                type="button"
                                onClick={() => setMdTab('write')}
                                className={`rounded-md px-2.5 py-1 font-semibold ${mdTab === 'write' ? 'bg-[#0D9488] text-white' : 'text-slate-600'}`}
                              >
                                Write
                              </button>
                              <button
                                type="button"
                                onClick={() => setMdTab('preview')}
                                className={`rounded-md px-2.5 py-1 font-semibold ${mdTab === 'preview' ? 'bg-[#0D9488] text-white' : 'text-slate-600'}`}
                              >
                                Preview
                              </button>
                            </div>
                          </div>
                          {mdTab === 'write' ? (
                            <textarea
                              rows={6}
                              value={lessonMarkdown}
                              onChange={(e) => setLessonMarkdown(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 bg-white p-3.5 font-mono text-xs"
                            />
                          ) : (
                            <div className="min-h-[140px] rounded-xl border border-slate-200 bg-white p-4">
                              <MarkdownContent content={lessonMarkdown} />
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs">
                          <label className="flex items-center gap-2 font-semibold text-zinc-900">
                            Est. Duration (min)
                            <input
                              type="number"
                              min={1}
                              value={durationMinutes}
                              onChange={(e) => setDurationMinutes(Number(e.target.value))}
                              className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 font-medium text-zinc-900">
                            <input type="checkbox" checked={isMandatory} onChange={(e) => setIsMandatory(e.target.checked)} />
                            Mandatory for completion
                          </label>
                          <label className="flex items-center gap-1.5 font-medium text-zinc-900">
                            <input type="checkbox" checked={isSequential} onChange={(e) => setIsSequential(e.target.checked)} />
                            Require previous lesson completion
                          </label>
                        </div>

                        <div className="flex gap-2">
                          <LoadingButton
                            type="button"
                            disabled={lessonTitle.trim().length < 2}
                            loading={saveLessonMutation.isPending}
                            loadingText="Saving Lesson..."
                            onClick={() => saveLessonMutation.mutate()}
                          >
                            {editingLessonId ? 'Update Lesson' : 'Save Lesson'}
                          </LoadingButton>
                          <button
                            type="button"
                            onClick={resetLessonForm}
                            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Attach Resource Modal */}
      {resourceLessonId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-zinc-900">Attach Downloadable Resource</h4>
              <button type="button" onClick={() => setResourceLessonId(null)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-900">Resource Title</label>
              <input
                value={resourceTitle}
                onChange={(e) => setResourceTitle(e.target.value)}
                placeholder="e.g., SQL Cheat Sheet PDF"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <FileUploader
              purpose="resource"
              onUploaded={(asset) => setResourceFileAssetId(asset.id)}
            />
            <div>
              <label className="block text-xs font-semibold text-zinc-900">Or External Resource URL</label>
              <input
                value={resourceExternalUrl}
                onChange={(e) => setResourceExternalUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <LoadingButton
              type="button"
              className="w-full"
              disabled={!resourceTitle.trim() || (!resourceFileAssetId && !resourceExternalUrl.trim())}
              loading={addResourceMutation.isPending}
              loadingText="Attaching Resource..."
              onClick={() => addResourceMutation.mutate()}
            >
              Attach Resource
            </LoadingButton>
          </div>
        </div>
      )}

      {/* Lesson Preview Modal */}
      {previewLesson && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-semibold text-[#0D9488]">{previewLesson.type}</span>
                <h4 className="text-lg font-bold text-zinc-900">{previewLesson.title}</h4>
              </div>
              <button type="button" onClick={() => setPreviewLesson(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            {previewLesson.videoUrl && getYouTubeEmbedUrl(previewLesson.videoUrl) && (
              <div className="aspect-video overflow-hidden rounded-xl border border-slate-200">
                <iframe
                  src={getYouTubeEmbedUrl(previewLesson.videoUrl)!}
                  title={previewLesson.title}
                  className="h-full w-full"
                  allowFullScreen
                />
              </div>
            )}
            <MarkdownContent content={previewLesson.contentMarkdown ?? '_No markdown content._'} />
          </div>
        </div>
      )}
    </div>
  );
}
