'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertCircle, Award, CheckCircle2, Clock, Download, ExternalLink } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

interface EnrollmentCertItem {
  id: string;
  course: { id: string; title: string; certificateEnabled: boolean };
  certificate?: { id: string } | null;
  completionSummary?: {
    lessonCompletion: { completed: number; total: number; mandatoryCompleted: number; mandatoryTotal: number; percentage: number };
    assessmentCompletion: { passed: number; totalMandatory: number; pending: number; failed: number };
    assignmentCompletion: { passed: number; totalMandatory: number; awaitingEvaluation: number; failed: number; pendingSubmission: number };
    academicStatus: string;
    academicStatusLabel: string;
    certificateEligible: boolean;
    certificateStatus: string;
    reasons: string[];
    missingRequirements: Array<{
      type: string;
      id: string;
      title: string;
      status: string;
      detail: string;
      actionHref: string;
    }>;
  };
}

export default function LearnerCertificatesPage() {
  const queryClient = useQueryClient();
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const { data: certData, isLoading } = useQuery({
    queryKey: ['my-certificates'],
    queryFn: () =>
      apiFetch<{
        certificates: Array<{
          id: string;
          certificateNumber: string;
          issuedAt: string;
          isRevoked: boolean;
          course: { title: string };
        }>;
      }>('/certificates'),
  });

  const { data: enrData, refetch: refetchEnrollments } = useQuery({
    queryKey: ['my-enrollments'],
    queryFn: () => apiFetch<{ enrollments: EnrollmentCertItem[] }>('/enrollments'),
  });

  const claimMutation = useMutation({
    mutationFn: (enrollmentId: string) => {
      setClaimingId(enrollmentId);
      return apiFetch<{ message: string }>(`/certificates/claim/${enrollmentId}`, { method: 'POST' });
    },
    onSuccess: (res) => {
      toast.success(res.message);
      setClaimingId(null);
      void queryClient.invalidateQueries({ queryKey: ['my-certificates'] });
      void queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
    },
    onError: (err) => {
      setClaimingId(null);
      toast.error(err instanceof ApiClientError ? err.message : 'Not eligible for certificate yet.');
    },
  });

  const pendingCourses = (enrData?.enrollments ?? []).filter(
    (e) => e.course.certificateEnabled && !e.certificate
  );

  return (
    <PortalShell
      portalTitle="Learner Portal"
      sections={learnerSections}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Certificates' }]}
    >
      <PageHeader
        title="My Certificates"
        description="Track course completion checklists and download A4 landscape PDF certificates with QR verification."
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (certData?.certificates ?? []).length === 0 ? (
        <EmptyState
          title="No certificates earned yet"
          description="Complete all mandatory lessons, assessments, and assignments in a certificate-enabled course to unlock your certificate."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {certData!.certificates.map((cert) => (
            <div
              key={cert.id}
              className="rounded-2xl border-2 border-amber-200/80 bg-gradient-to-br from-[#FFFDF9] via-white to-[#F0FDFA] p-6 shadow-xs"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0D9488] text-white">
                  <Award className="h-6 w-6" />
                </span>
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-xs font-semibold text-zinc-900">
                  {cert.certificateNumber}
                </span>
              </div>
              <h2 className="mt-4 text-lg font-bold text-zinc-900">{cert.course.title}</h2>
              <p className="mt-1 text-xs text-slate-600">Issued: {formatDateTimeIST(cert.issuedAt)}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <a
                  href={`/api/v1/certificates/${cert.id}/download`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </a>
                <Link
                  href={`/verify/${cert.certificateNumber}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Verify Link
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {pendingCourses.length > 0 && (
        <div className="mt-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-zinc-900">Course Certificate Eligibility Checklist</h2>
            <button
              type="button"
              onClick={() => void refetchEnrollments()}
              className="text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Refresh Status
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {pendingCourses.map((e) => {
              const s = e.completionSummary;
              return (
                <div key={e.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-zinc-900">{e.course.title}</h3>
                      <p className="text-xs text-slate-500">
                        Academic Status: <span className="font-semibold text-zinc-800">{s?.academicStatusLabel ?? 'In Progress'}</span>
                      </p>
                    </div>
                    <StatusBadge status={s?.certificateEligible ? 'ELIGIBLE' : s?.academicStatus ?? 'PENDING'} />
                  </div>

                  {s && (
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-slate-500">Lessons</p>
                        <p className="mt-0.5 font-bold text-zinc-900">
                          {s.lessonCompletion.mandatoryCompleted}/{s.lessonCompletion.mandatoryTotal}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-slate-500">Assessments</p>
                        <p className="mt-0.5 font-bold text-zinc-900">
                          {s.assessmentCompletion.passed}/{s.assessmentCompletion.totalMandatory}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-slate-500">Assignments</p>
                        <p className="mt-0.5 font-bold text-zinc-900">
                          {s.assignmentCompletion.passed}/{s.assignmentCompletion.totalMandatory}
                        </p>
                      </div>
                    </div>
                  )}

                  {s && s.missingRequirements.length > 0 ? (
                    <div className="space-y-2">
                      {s.missingRequirements.map((req) => (
                        <div
                          key={`${req.type}-${req.id}`}
                          className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900"
                        >
                          <div className="flex items-start gap-2">
                            {req.status === 'AWAITING_EVALUATION' ? (
                              <Clock className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                            ) : (
                              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                            )}
                            <div>
                              <p className="font-semibold">{req.title}</p>
                              <p className="mt-0.5 text-amber-800">{req.detail}</p>
                            </div>
                          </div>
                          <Link
                            href={req.actionHref}
                            className="shrink-0 rounded-lg bg-white px-2.5 py-1 font-semibold text-[#0D9488] border border-amber-200 hover:bg-teal-50"
                          >
                            Open →
                          </Link>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>All mandatory requirements are complete! You can generate your certificate now.</span>
                    </div>
                  )}

                  <LoadingButton
                    size="sm"
                    className="w-full"
                    disabled={s ? !s.certificateEligible : false}
                    loading={claimMutation.isPending && claimingId === e.id}
                    loadingText="Generating Certificate..."
                    onClick={() => claimMutation.mutate(e.id)}
                  >
                    {s?.certificateEligible ? 'Generate & Claim Certificate' : 'Requirements Incomplete'}
                  </LoadingButton>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </PortalShell>
  );
}
