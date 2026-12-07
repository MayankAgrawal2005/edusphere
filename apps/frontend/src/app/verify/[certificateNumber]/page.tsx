'use client';

import React, { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, XCircle } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { apiFetch } from '@/lib/api';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';

export default function VerifyCertificatePage({
  params,
}: {
  params: Promise<{ certificateNumber: string }>;
}) {
  const { certificateNumber } = use(params);

  const { data, isLoading, error } = useQuery({
    queryKey: ['verify-certificate', certificateNumber],
    queryFn: () =>
      apiFetch<{
        valid: boolean;
        certificate: {
          certificateNumber: string;
          learnerName: string;
          courseTitle: string;
          issuedAt: string;
          isRevoked: boolean;
          revocationReason?: string | null;
        };
      }>(`/certificates/verify/${certificateNumber}`),
  });

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4 py-16">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          {isLoading ? (
            <p className="text-center text-sm text-slate-500">Verifying certificate...</p>
          ) : error || !data ? (
            <div className="text-center">
              <XCircle className="mx-auto h-12 w-12 text-red-500" />
              <h1 className="mt-4 text-xl font-bold text-slate-900">Certificate Not Found</h1>
              <p className="mt-2 text-sm text-slate-600">
                No certificate matching number <span className="font-mono">{certificateNumber}</span> exists.
              </p>
            </div>
          ) : (
            <div className="text-center">
              {data.valid ? (
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              ) : (
                <XCircle className="mx-auto h-12 w-12 text-red-600" />
              )}
              <h1 className="mt-4 text-2xl font-bold text-slate-900">
                {data.valid ? 'Verified EduSphere Certificate' : 'Certificate Revoked'}
              </h1>
              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-6 text-left space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Certificate Number</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {data.certificate.certificateNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Learner</span>
                  <span className="font-semibold text-slate-900">{data.certificate.learnerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Course</span>
                  <span className="font-semibold text-indigo-600">{data.certificate.courseTitle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Issued On</span>
                  <span className="text-slate-900">{formatDateTimeIST(data.certificate.issuedAt)}</span>
                </div>
                {data.certificate.isRevoked && data.certificate.revocationReason && (
                  <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
                    Revocation reason: {data.certificate.revocationReason}
                  </div>
                )}
              </div>
              <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Award className="h-4 w-4 text-indigo-600" />
                Issued by EduSphere Learning Platform
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
