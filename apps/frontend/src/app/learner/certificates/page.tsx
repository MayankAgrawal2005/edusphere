'use client';

import React from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, Download, ExternalLink } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function LearnerCertificatesPage() {
  const queryClient = useQueryClient();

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

  const { data: enrData } = useQuery({
    queryKey: ['my-enrollments'],
    queryFn: () =>
      apiFetch<{
        enrollments: Array<{
          id: string;
          course: { id: string; title: string; certificateEnabled: boolean };
          certificate?: { id: string } | null;
        }>;
      }>('/enrollments'),
  });

  const claimMutation = useMutation({
    mutationFn: (enrollmentId: string) =>
      apiFetch<{ message: string }>(`/certificates/claim/${enrollmentId}`, { method: 'POST' }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['my-certificates'] });
      void queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Not eligible for certificate yet.');
    },
  });

  const claimable = (enrData?.enrollments ?? []).filter(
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
        description="Download A4 landscape PDF certificates with embedded QR verification codes."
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

      {claimable.length > 0 && (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-zinc-900">Pending Course Certificates</h2>
          <div className="mt-4 space-y-3">
            {claimable.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="text-sm font-semibold text-zinc-900">{e.course.title}</span>
                <LoadingButton
                  size="sm"
                  loading={claimMutation.isPending}
                  loadingText="Checking Eligibility..."
                  onClick={() => claimMutation.mutate(e.id)}
                >
                  Check Eligibility & Claim
                </LoadingButton>
              </div>
            ))}
          </div>
        </div>
      )}
    </PortalShell>
  );
}
