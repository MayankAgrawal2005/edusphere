'use client';

import React from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, Download, ExternalLink } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalLayout } from '@/components/PortalLayout';
import { learnerNav } from '@/components/learner-nav';

export default function LearnerCertificatesPage() {
  const queryClient = useQueryClient();

  const { data: certData } = useQuery({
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
    <PortalLayout
      portalTitle="Learner Portal"
      navItems={learnerNav}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Certificates' }]}
    >
      <h1 className="text-2xl font-bold text-slate-900">My Certificates</h1>
      <p className="mt-1 text-sm text-slate-600">Download verified PDF certificates or check pending course requirements.</p>

      <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
        {(certData?.certificates ?? []).map((cert) => (
          <div key={cert.id} className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between">
              <Award className="h-8 w-8 text-indigo-600" />
              <span className="font-mono text-xs text-slate-500">{cert.certificateNumber}</span>
            </div>
            <h2 className="mt-3 text-lg font-semibold text-slate-900">{cert.course.title}</h2>
            <p className="mt-1 text-xs text-slate-500">Issued: {formatDateTimeIST(cert.issuedAt)}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a
                href={`/api/v1/certificates/${cert.id}/download`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </a>
              <Link
                href={`/verify/${cert.certificateNumber}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Verify Link
              </Link>
            </div>
          </div>
        ))}
      </div>

      {claimable.length > 0 && (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Pending Course Certificates</h2>
          <div className="mt-4 space-y-3">
            {claimable.map((e) => (
              <div key={e.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                <span className="text-sm font-medium text-slate-800">{e.course.title}</span>
                <button
                  type="button"
                  disabled={claimMutation.isPending}
                  onClick={() => claimMutation.mutate(e.id)}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Check Eligibility & Claim
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
