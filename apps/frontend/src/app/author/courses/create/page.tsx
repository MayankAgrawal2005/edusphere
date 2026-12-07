'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2 } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { FileUploader } from '@/components/ui/FileUploader';
import { CurriculumBuilderPanel } from '@/components/author/CurriculumBuilderPanel';
import { AssessmentBuilderPanel } from '@/components/author/AssessmentBuilderPanel';
import { AssignmentBuilderPanel } from '@/components/author/AssignmentBuilderPanel';

const STEPS = [
  'Basic Information',
  'Settings & Pricing',
  'Curriculum',
  'Assessments',
  'Assignments',
  'Preview & Submit',
];

function AuthorCreateCourseWizardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCourseId = searchParams.get('courseId');
  const [step, setStep] = useState(0);
  const [courseId, setCourseId] = useState<string | null>(initialCourseId);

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

  const { data: catData } = useQuery({
    queryKey: ['public-categories'],
    queryFn: () => apiFetch<{ categories: Array<{ id: string; name: string }> }>('/categories'),
  });

  const { data: hydratedCourse } = useQuery({
    queryKey: ['wizard-course-hydrate', courseId],
    queryFn: () =>
      apiFetch<{
        course: {
          id: string;
          title: string;
          slug: string;
          shortDescription: string;
          detailedDescription: string;
          categoryId: string;
          difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
          durationMinutes: number;
          thumbnailUrl?: string | null;
          isFree: boolean;
          pricePaise: number;
          learningOutcomes: string[];
          requirements: string[];
          certificateEnabled: boolean;
          topics: Array<{ id: string; lessons: Array<{ id: string }> }>;
          assessments: Array<{ id: string }>;
          assignments: Array<{ id: string }>;
        };
      }>(`/courses/${courseId}`),
    enabled: !!courseId,
  });

  useEffect(() => {
    const c = hydratedCourse?.course;
    if (!c) return;
    setTitle(c.title);
    setSlug(c.slug);
    setShortDescription(c.shortDescription);
    setDetailedDescription(c.detailedDescription);
    setCategoryId(c.categoryId);
    setDifficulty(c.difficulty);
    setDurationMinutes(c.durationMinutes);
    setThumbnailUrl(c.thumbnailUrl ?? '');
    setIsFree(c.isFree);
    setPriceRupees(Math.round(c.pricePaise / 100));
    if (c.learningOutcomes.length) setOutcomesText(c.learningOutcomes.join('\n'));
    if (c.requirements.length) setRequirementsText(c.requirements.join('\n'));
    setCertificateEnabled(c.certificateEnabled);
  }, [hydratedCourse]);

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
      router.replace(`/author/courses/create?courseId=${res.course.id}`);
      toast.success(res.message);
      setStep((s) => s + 1);
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to save course step.'),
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

        {step === 2 && courseId && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">Step 3: Dynamic Curriculum Builder</h2>
                <p className="text-xs text-slate-500">
                  Add multiple modules, video/text lessons, and downloadable resources. All changes save directly to Supabase.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                >
                  Save & Continue to Assessments →
                </button>
              </div>
            </div>
            <CurriculumBuilderPanel courseId={courseId} />
          </div>
        )}

        {step === 3 && courseId && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">Step 4: Multi-Question Assessment Builder</h2>
                <p className="text-xs text-slate-500">
                  Create one or more assessments with multiple questions, explicit correct answers, CSV import, or Question Bank reuse.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                >
                  Continue to Assignments →
                </button>
              </div>
            </div>
            <AssessmentBuilderPanel courseId={courseId} />
          </div>
        )}

        {step === 4 && courseId && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">Step 5: Assignments & Dynamic Rubrics</h2>
                <p className="text-xs text-slate-500">
                  Create practical assignments with multi-criterion grading rubrics.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(5)}
                  className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                >
                  Continue to Preview →
                </button>
              </div>
            </div>
            <AssignmentBuilderPanel courseId={courseId} />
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
              {hydratedCourse?.course && (
                <p className="text-xs text-slate-700">
                  {hydratedCourse.course.topics.length} topic(s) ·{' '}
                  {hydratedCourse.course.topics.reduce((s, t) => s + t.lessons.length, 0)} lesson(s) ·{' '}
                  {hydratedCourse.course.assessments.length} assessment(s) ·{' '}
                  {hydratedCourse.course.assignments.length} assignment(s)
                </p>
              )}
              <p className="text-xs text-slate-600">
                Submit this course for administrator review & staff allocation, or continue editing in the Course Builder.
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
                Open in Course Builder
              </button>
            </div>
          </div>
        )}
      </div>
    </PortalShell>
  );
}

export default function AuthorCreateCourseWizardPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading course wizard...</div>}>
      <AuthorCreateCourseWizardInner />
    </Suspense>
  );
}
