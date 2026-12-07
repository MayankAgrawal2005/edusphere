'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { PortalShell } from '@/components/ui/PortalShell';
import { assessorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SkeletonCard } from '@/components/ui/Skeleton';

interface SubmissionItem {
  id: string;
  status: string;
  textContent?: string | null;
  submittedAt: string;
  user: { fullName: string; email: string };
  assignment: {
    title: string;
    instructions: string;
    course: { title: string };
    rubric?: { criteria: Array<{ id: string; title: string; maxMarks: string }> } | null;
  };
  attachments: Array<{ id: string; fileAssetId: string; fileName: string }>;
  grade?: { totalMarks: string; maxMarks: string; percentage: string; isPublished: boolean } | null;
}

export default function AssessorReviewWorkspacePage({
  params,
}: {
  params: Promise<{ submissionId: string }>;
}) {
  const { submissionId } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [downloadingAssetId, setDownloadingAssetId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['assessor-queue'],
    queryFn: () => apiFetch<{ submissions: SubmissionItem[] }>('/submissions/queue'),
  });

  const sub = data?.submissions.find((s) => s.id === submissionId);
  const criteria = sub?.assignment.rubric?.criteria ?? [];

  const gradeMutation = useMutation({
    mutationFn: (publish: boolean) =>
      apiFetch<{ message: string }>(`/grading/submissions/${submissionId}`, {
        method: 'POST',
        body: JSON.stringify({
          scores: criteria.map((c) => ({
            criterionId: c.id,
            score: Number(scores[c.id] ?? 0),
          })),
          feedback,
          publish,
        }),
      }),
    onSuccess: (res, publish) => {
      if (publish) {
        queryClient.setQueryData<{ submissions: SubmissionItem[] }>(queryKeys.assessor.queue, (prev) =>
          prev
            ? {
                submissions: prev.submissions.map((s) =>
                  s.id === submissionId
                    ? { ...s, status: 'GRADED', grade: { totalMarks: '0', maxMarks: '0', percentage: '0', isPublished: true } }
                    : s
                ),
              }
            : prev
        );
      }
      toast.success(res.message);
      setConfirmPublish(false);
      void queryClient.invalidateQueries({ queryKey: queryKeys.assessor.queue });
      void queryClient.invalidateQueries({ queryKey: queryKeys.learner.assignments });
      void queryClient.invalidateQueries({ queryKey: queryKeys.learner.enrollments });
      void queryClient.invalidateQueries({ queryKey: ['instructor-students'] });
      if (publish) router.push('/assessor/graded');
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Grading failed.'),
  });

  const openAttachment = async (fileAssetId: string, fileName: string) => {
    try {
      setDownloadingAssetId(fileAssetId);
      const res = await apiFetch<{ signedUrl: string; mimeType?: string }>(`/uploads/${fileAssetId}/signed-url`);
      const isPreviewable =
        res.mimeType?.startsWith('image/') || res.mimeType === 'application/pdf';
      if (isPreviewable) {
        window.open(res.signedUrl, '_blank', 'noopener,noreferrer');
      } else {
        const a = document.createElement('a');
        a.href = res.signedUrl;
        a.download = fileName;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to download attachment.');
    } finally {
      setDownloadingAssetId(null);
    }
  };

  return (
    <PortalShell
      portalTitle="Assessor Portal"
      sections={assessorSections}
      breadcrumbs={[
        { label: 'Assessor', href: '/assessor' },
        { label: 'Pending', href: '/assessor/pending' },
        { label: sub?.user.fullName ?? 'Grading Workspace' },
      ]}
    >
      <PageHeader
        title={sub?.assignment.title ?? 'Grading Workspace'}
        description={sub ? `${sub.assignment.course.title} · Learner: ${sub.user.fullName} (${sub.user.email})` : ''}
        actions={
          <Link href="/assessor/pending" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold">
            ← Back to Queue
          </Link>
        }
      />

      {isLoading || !sub ? (
        <SkeletonCard />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Submission Content */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 space-y-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Instructions</p>
              <p className="mt-1 text-sm text-slate-600">{sub.assignment.instructions}</p>
            </div>
            <div className="border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Submitted Response</p>
                <span className="text-xs text-slate-500">{formatDateTimeIST(sub.submittedAt)}</span>
              </div>
              <div className="mt-2 rounded-xl bg-slate-50 p-4 text-sm text-zinc-900 whitespace-pre-wrap">
                {sub.textContent || 'No text response provided.'}
              </div>
            </div>

            {sub.attachments.length > 0 && (
              <div className="border-t border-slate-100 pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Attachments</p>
                <div className="mt-2 space-y-2">
                  {sub.attachments.map((att) => (
                    <button
                      key={att.id}
                      type="button"
                      disabled={downloadingAssetId === att.fileAssetId}
                      onClick={() => void openAttachment(att.fileAssetId, att.fileName)}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-zinc-900 hover:border-[#0D9488] disabled:opacity-60"
                    >
                      <span>{att.fileName}</span>
                      <span className="inline-flex items-center gap-1.5 text-[#0D9488]">
                        {downloadingAssetId === att.fileAssetId ? 'Preparing Download...' : 'Download / Preview'}
                        <Download className="h-4 w-4" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Rubric Evaluation */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 space-y-4 h-fit">
            <h2 className="text-base font-bold text-zinc-900">Rubric Evaluation</h2>
            {criteria.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-zinc-900">{c.title}</label>
                  <span className="text-xs text-slate-500">Max: {c.maxMarks}</span>
                </div>
                <input
                  type="number"
                  min={0}
                  max={Number(c.maxMarks)}
                  value={scores[c.id] ?? ''}
                  onChange={(e) => setScores((s) => ({ ...s, [c.id]: e.target.value }))}
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  placeholder={`0 - ${c.maxMarks}`}
                />
              </div>
            ))}

            <div>
              <label className="block text-xs font-bold text-zinc-900">Written Feedback</label>
              <textarea
                rows={4}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Provide constructive, actionable feedback..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <LoadingButton
                type="button"
                variant="outline"
                loading={gradeMutation.isPending}
                loadingText="Saving..."
                onClick={() => gradeMutation.mutate(false)}
                className="flex-1"
              >
                Save Draft
              </LoadingButton>
              <LoadingButton
                type="button"
                onClick={() => setConfirmPublish(true)}
                className="flex-1"
              >
                Publish Grade
              </LoadingButton>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmPublish}
        title="Publish grade?"
        description="The learner will immediately see these marks and feedback. Future changes must follow the re-evaluation process."
        confirmLabel="Publish Grade"
        loading={gradeMutation.isPending}
        loadingText="Publishing Grade..."
        onCancel={() => setConfirmPublish(false)}
        onConfirm={() => gradeMutation.mutate(true)}
      />
    </PortalShell>
  );
}
