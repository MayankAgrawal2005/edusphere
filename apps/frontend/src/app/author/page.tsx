'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookPlus, FileSpreadsheet, Send } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalLayout, NavItem } from '@/components/PortalLayout';

const authorNav: NavItem[] = [
  { label: 'Course Workspace', href: '/author', icon: <BookPlus className="h-4 w-4" /> },
];

export default function CourseAuthorPage() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [detailedDescription, setDetailedDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [csvContent, setCsvContent] = useState('');
  const [csvPreview, setCsvPreview] = useState<{ valid: boolean; errors: Array<{ row: number; message: string }>; valid_rows?: number } | null>(null);

  const { data: catData } = useQuery({
    queryKey: ['public-categories'],
    queryFn: () => apiFetch<{ categories: Array<{ id: string; name: string }> }>('/categories'),
  });

  const { data: coursesData } = useQuery({
    queryKey: ['author-courses'],
    queryFn: () =>
      apiFetch<{ courses: Array<{ id: string; title: string; slug: string; status: string }> }>(
        '/courses?scope=author'
      ),
  });

  const createCourse = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/courses', {
        method: 'POST',
        body: JSON.stringify({
          title,
          slug: slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          shortDescription,
          detailedDescription,
          categoryId: categoryId || catData?.categories[0]?.id,
          isFree: true,
        }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setTitle('');
      setSlug('');
      setShortDescription('');
      setDetailedDescription('');
      void queryClient.invalidateQueries({ queryKey: ['author-courses'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to create course.'),
  });

  const submitReview = useMutation({
    mutationFn: (courseId: string) =>
      apiFetch<{ message: string }>(`/courses/${courseId}/submit-review`, { method: 'POST' }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['author-courses'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Submission failed.'),
  });

  const validateCsv = useMutation({
    mutationFn: () =>
      apiFetch<{ valid: boolean; errors: Array<{ row: number; message: string }>; valid_rows?: number }>(
        '/assessments/csv/validate',
        { method: 'POST', body: JSON.stringify({ csvContent }) }
      ),
    onSuccess: (res) => setCsvPreview(res),
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'CSV validation failed.'),
  });

  return (
    <PortalLayout
      portalTitle="Course Author Studio"
      navItems={authorNav}
      breadcrumbs={[{ label: 'Course Author' }, { label: 'Workspace' }]}
    >
      <h1 className="text-2xl font-bold text-slate-900">Course Authoring Workspace</h1>
      <p className="mt-1 text-sm text-slate-600">Create draft courses, validate question banks, and submit for publishing.</p>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Create New Course Draft</h2>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Course title"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="course-slug (auto-generated if empty)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {(catData?.categories ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            placeholder="Short summary (at least 10 characters)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={3}
            value={detailedDescription}
            onChange={(e) => setDetailedDescription(e.target.value)}
            placeholder="Detailed course description (at least 20 characters)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={createCourse.isPending}
            onClick={() => createCourse.mutate()}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Create Draft Course
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Question Bank CSV Validator</h2>
          </div>
          <p className="text-xs text-slate-500">
            Columns: prompt, option_a, option_b, option_c, option_d, correct_options, marks
          </p>
          <textarea
            rows={5}
            value={csvContent}
            onChange={(e) => setCsvContent(e.target.value)}
            placeholder="Paste CSV content here..."
            className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs"
          />
          <button
            type="button"
            disabled={validateCsv.isPending}
            onClick={() => validateCsv.mutate()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            Preview & Validate CSV
          </button>
          {csvPreview && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="font-semibold">
                Status: {csvPreview.valid ? 'Valid' : 'Has Errors'} ({csvPreview.valid_rows ?? 0} valid rows)
              </p>
              {csvPreview.errors.map((e, i) => (
                <p key={i} className="text-red-600">
                  Row {e.row}: {e.message}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">My Authored Courses</h2>
        <div className="mt-4 space-y-3">
          {(coursesData?.courses ?? []).map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">{c.title}</p>
                <p className="text-xs text-slate-500">Status: {c.status}</p>
              </div>
              {['DRAFT', 'CHANGES_REQUESTED'].includes(c.status) && (
                <button
                  type="button"
                  onClick={() => submitReview.mutate(c.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Send className="h-3.5 w-3.5" />
                  Submit for Review
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </PortalLayout>
  );
}
