'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2 } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { FileUploader } from '@/components/ui/FileUploader';

const STEPS = [
  'Basic Information',
  'Settings & Pricing',
  'Curriculum',
  'Assessments',
  'Assignments',
  'Preview & Submit',
];

export default function AuthorCreateCourseWizardPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [courseId, setCourseId] = useState<string | null>(null);

  // Step 1
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [detailedDescription, setDetailedDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [difficulty, setDifficulty] = useState<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'>('BEGINNER');
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [thumbnailUrl, setThumbnailUrl] = useState('');

  // Step 2
  const [isFree, setIsFree] = useState(true);
  const [priceRupees, setPriceRupees] = useState(499);
  const [outcomesText, setOutcomesText] = useState('Build practical skills\nApply concepts in projects');
  const [requirementsText, setRequirementsText] = useState('Basic computer familiarity');
  const [certificateEnabled, setCertificateEnabled] = useState(true);

  // Step 3 (Quick Topic + Lesson)
  const [topicTitle, setTopicTitle] = useState('Module 1: Core Foundations');
  const [topicId, setTopicId] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonType, setLessonType] = useState<'TEXT' | 'VIDEO'>('TEXT');
  const [lessonMarkdown, setLessonMarkdown] = useState('# Welcome\n\nWrite your lesson content here.');
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');

  // Step 4 (Quick Assessment)
  const [assessTitle, setAssessTitle] = useState('Module Knowledge Check');
  const [qPrompt, setQPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');

  // Step 5 (Quick Assignment)
  const [assignTitle, setAssignTitle] = useState('Practical Course Assignment');
  const [assignDesc, setAssignDesc] = useState('Apply your skills to solve a real-world problem.');
  const [assignInstr, setAssignInstr] = useState('Submit a concise summary and attach supporting files.');

  const { data: catData } = useQuery({
    queryKey: ['public-categories'],
    queryFn: () => apiFetch<{ categories: Array<{ id: string; name: string }> }>('/categories'),
  });

  const saveStep1Or2 = useMutation({
    mutationFn: async () => {
      const payload = {
        title,
        slug: slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        shortDescription,
        detailedDescription,
        categoryId: categoryId || catData?.categories[0]?.id || '',
        difficulty,
        durationMinutes,
        thumbnailUrl,
        isFree,
        pricePaise: isFree ? 0 : Math.round(priceRupees * 100),
        learningOutcomes: outcomesText.split('\n').map((s) => s.trim()).filter(Boolean),
        requirements: requirementsText.split('\n').map((s) => s.trim()).filter(Boolean),
        certificateEnabled,
      };
      if (!courseId) {
        return apiFetch<{ course: { id: string }; message: string }>('/courses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<{ course: { id: string }; message: string }>(`/courses/${courseId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (res) => {
      setCourseId(res.course.id);
      toast.success(res.message);
      setStep((s) => s + 1);
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to save course step.'),
  });

  const addCurriculumMutation = useMutation({
    mutationFn: async () => {
      if (!courseId) throw new Error('Save course details first.');
      let activeTopicId = topicId;
      if (!activeTopicId) {
        const tRes = await apiFetch<{ topic: { id: string } }>('/topics', {
          method: 'POST',
          body: JSON.stringify({ courseId, title: topicTitle, orderIndex: 1 }),
        });
        activeTopicId = tRes.topic.id;
        setTopicId(activeTopicId);
      }
      if (lessonTitle.trim()) {
        await apiFetch('/lessons', {
          method: 'POST',
          body: JSON.stringify({
            topicId: activeTopicId,
            title: lessonTitle,
            slug: lessonTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            type: lessonType,
            contentMarkdown: lessonMarkdown,
            videoProvider: lessonType === 'VIDEO' ? 'youtube' : undefined,
            videoUrl: lessonType === 'VIDEO' ? lessonVideoUrl : undefined,
            orderIndex: 1,
          }),
        });
      }
    },
    onSuccess: () => {
      toast.success('Curriculum saved.');
      setStep(3);
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Failed to add curriculum.'),
  });

  const addAssessmentMutation = useMutation({
    mutationFn: async () => {
      if (!courseId) return;
      if (!qPrompt.trim()) return;
      await apiFetch('/assessments', {
        method: 'POST',
        body: JSON.stringify({
          courseId,
          title: assessTitle,
          timeLimitMinutes: 20,
          maxAttempts: 3,
          passingPercentage: 60,
          questions: [
            {
              prompt: qPrompt,
              marks: 5,
              options: [
                { label: optA || 'Option A', isCorrect: true },
                { label: optB || 'Option B', isCorrect: false },
              ],
            },
          ],
        }),
      });
    },
    onSuccess: () => {
      if (qPrompt.trim()) toast.success('Assessment saved.');
      setStep(4);
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Failed to save assessment.'),
  });

  const addAssignmentMutation = useMutation({
    mutationFn: async () => {
      if (!courseId) return;
      await apiFetch('/assignments', {
        method: 'POST',
        body: JSON.stringify({
          courseId,
          title: assignTitle,
          description: assignDesc,
          instructions: assignInstr,
          maxMarks: 20,
          criteria: [{ title: 'Completeness & Accuracy', maxMarks: 20, weight: 1 }],
        }),
      });
    },
    onSuccess: () => {
      toast.success('Assignment & rubric saved.');
      setStep(5);
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Failed to save assignment.'),
  });

  const submitReviewMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>(`/courses/${courseId}/submit-review`, { method: 'POST' }),
    onSuccess: (res) => {
      toast.success(res.message);
      router.push('/author/courses');
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Submission failed.'),
  });

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[
        { label: 'Course Author', href: '/author' },
        { label: 'Create Course Wizard' },
      ]}
    >
      <PageHeader title="Create Course Wizard" description="Build your course step-by-step with persistent cloud saving." />

      {/* Stepper */}
      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-6">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            disabled={!courseId && idx > 0}
            onClick={() => setStep(idx)}
            className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
              step === idx
                ? 'border-[#0D9488] bg-[#0D9488] text-white'
                : idx < step
                  ? 'border-teal-200 bg-[#F0FDFA] text-[#0F766E]'
                  : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            <span className="block text-[10px] opacity-80">Step {idx + 1}</span>
            <span className="truncate block">{label}</span>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        {step === 0 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-lg font-bold text-zinc-900">Step 1: Basic Information</h2>
            <div>
              <label className="block text-xs font-semibold text-zinc-900">Course Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Applied Machine Learning Foundations"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-900">URL Slug</label>
                <input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="auto-generated-from-title"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-900">Category</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                >
                  {(catData?.categories ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-900">Short Description</label>
              <input
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="Concise summary shown on course cards (min 10 chars)"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-900">Detailed Description</label>
              <textarea
                rows={4}
                value={detailedDescription}
                onChange={(e) => setDetailedDescription(e.target.value)}
                placeholder="Comprehensive overview of what learners will achieve (min 20 chars)"
                className="mt-1 w-full rounded-xl border border-slate-300 p-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-900 mb-1.5">Course Thumbnail (Supabase Storage)</label>
              <FileUploader
                purpose="thumbnail"
                accept=".png,.jpg,.jpeg,.webp"
                onUploaded={(a) => {
                  if (a.publicUrl) setThumbnailUrl(a.publicUrl);
                }}
              />
            </div>
            <LoadingButton
              type="button"
              loading={saveStep1Or2.isPending}
              loadingText="Saving Draft..."
              onClick={() => saveStep1Or2.mutate()}
            >
              Save & Continue to Settings
            </LoadingButton>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-lg font-bold text-zinc-900">Step 2: Settings & Pricing</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-900">Difficulty Level</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                >
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-900">Estimated Duration (minutes)</label>
                <input
                  type="number"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} />
                Free Course
              </label>
              {!isFree && (
                <input
                  type="number"
                  value={priceRupees}
                  onChange={(e) => setPriceRupees(Number(e.target.value))}
                  placeholder="INR Price"
                  className="w-36 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              )}
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={certificateEnabled}
                  onChange={(e) => setCertificateEnabled(e.target.checked)}
                />
                Enable Certificate
              </label>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-900">Learning Outcomes (one per line)</label>
              <textarea
                rows={3}
                value={outcomesText}
                onChange={(e) => setOutcomesText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-900">Requirements (one per line)</label>
              <textarea
                rows={2}
                value={requirementsText}
                onChange={(e) => setRequirementsText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </div>
            <LoadingButton
              type="button"
              loading={saveStep1Or2.isPending}
              loadingText="Saving Settings..."
              onClick={() => saveStep1Or2.mutate()}
            >
              Save & Continue to Curriculum
            </LoadingButton>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-lg font-bold text-zinc-900">Step 3: Curriculum (First Topic & Lesson)</h2>
            <input
              value={topicTitle}
              onChange={(e) => setTopicTitle(e.target.value)}
              placeholder="Topic Title"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="First Lesson Title"
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <select
                value={lessonType}
                onChange={(e) => setLessonType(e.target.value as 'TEXT' | 'VIDEO')}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              >
                <option value="TEXT">Text / Markdown Lesson</option>
                <option value="VIDEO">Video Lesson</option>
              </select>
            </div>
            {lessonType === 'VIDEO' && (
              <input
                value={lessonVideoUrl}
                onChange={(e) => setLessonVideoUrl(e.target.value)}
                placeholder="YouTube Video URL (e.g., https://www.youtube.com/watch?v=...)"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            )}
            <textarea
              rows={5}
              value={lessonMarkdown}
              onChange={(e) => setLessonMarkdown(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
            />
            <LoadingButton
              type="button"
              loading={addCurriculumMutation.isPending}
              loadingText="Saving Curriculum..."
              onClick={() => addCurriculumMutation.mutate()}
            >
              Save & Continue to Assessments
            </LoadingButton>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-lg font-bold text-zinc-900">Step 4: Assessment Setup</h2>
            <input
              value={assessTitle}
              onChange={(e) => setAssessTitle(e.target.value)}
              placeholder="Assessment Title"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <input
              value={qPrompt}
              onChange={(e) => setQPrompt(e.target.value)}
              placeholder="Sample Question Prompt (optional)"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                value={optA}
                onChange={(e) => setOptA(e.target.value)}
                placeholder="Correct Option (A)"
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <input
                value={optB}
                onChange={(e) => setOptB(e.target.value)}
                placeholder="Distractor Option (B)"
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <LoadingButton
              type="button"
              loading={addAssessmentMutation.isPending}
              loadingText="Saving Assessment..."
              onClick={() => addAssessmentMutation.mutate()}
            >
              Save & Continue to Assignments
            </LoadingButton>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-lg font-bold text-zinc-900">Step 5: Practical Assignment & Rubric</h2>
            <input
              value={assignTitle}
              onChange={(e) => setAssignTitle(e.target.value)}
              placeholder="Assignment Title"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <textarea
              rows={2}
              value={assignDesc}
              onChange={(e) => setAssignDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
            <textarea
              rows={2}
              value={assignInstr}
              onChange={(e) => setAssignInstr(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
            <LoadingButton
              type="button"
              loading={addAssignmentMutation.isPending}
              loadingText="Saving Assignment..."
              onClick={() => addAssignmentMutation.mutate()}
            >
              Save & Continue to Preview
            </LoadingButton>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-lg font-bold text-zinc-900">Step 6: Readiness & Submit for Review</h2>
            <div className="rounded-xl border border-teal-200 bg-[#F0FDFA] p-4 space-y-2 text-sm">
              <p className="flex items-center gap-2 font-semibold text-[#0F766E]">
                <CheckCircle2 className="h-4 w-4" />
                Course Draft Saved: {title}
              </p>
              <p className="text-xs text-slate-600">
                You can submit this course for administrator approval now, or open the 3-panel Course Builder to add more topics and lessons.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <LoadingButton
                type="button"
                loading={submitReviewMutation.isPending}
                loadingText="Submitting Course..."
                onClick={() => submitReviewMutation.mutate()}
              >
                Submit for Administrator Review
              </LoadingButton>
              <button
                type="button"
                onClick={() => router.push(`/author/builder?courseId=${courseId}`)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900"
              >
                Open in 3-Panel Builder
              </button>
            </div>
          </div>
        )}
      </div>
    </PortalShell>
  );
}
