'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AdminCertificatesPage() {
  const queryClient = useQueryClient();
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-certificates'],
    queryFn: () =>
      apiFetch<{
        certificates: Array<{
          id: string;
          certificateNumber: string;
          issuedAt: string;
          isRevoked: boolean;
          user: { fullName: string; email: string };
          course: { title: string };
        }>;
      }>('/admin/certificates'),
  });

  const revokeMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>(`/certificates/${revokeTargetId}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: (res) => {
      const revokedId = revokeTargetId;
      queryClient.setQueryData<{
        certificates: Array<{
          id: string;
          certificateNumber: string;
          issuedAt: string;
          isRevoked: boolean;
          user: { fullName: string; email: string };
          course: { title: string };
        }>;
      }>(queryKeys.admin.certificates, (prev) =>
        prev
          ? {
              certificates: prev.certificates.map((c) =>
                c.id === revokedId ? { ...c, isRevoked: true } : c
              ),
            }
          : prev
      );
      toast.success(res.message);
      setRevokeTargetId(null);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.certificates });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Revocation failed.'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Certificates' }]}
    >
      <PageHeader title="Certificate Issuance Records" description="Inspect issued certificates and revoke invalid credentials with an audited reason." />
      {isLoading ? (
        <SkeletonTable rows={4} cols={5} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Certificate No</th>
                <th className="px-5 py-3.5">Learner</th>
                <th className="px-5 py-3.5">Course</th>
                <th className="px-5 py-3.5">Issued</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.certificates ?? []).map((c) => (
                <tr key={c.id}>
                  <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#0D9488]">
                    <Link href={`/verify/${c.certificateNumber}`} className="hover:underline">
                      {c.certificateNumber}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-zinc-900">{c.user.fullName}</p>
                    <p className="text-xs text-slate-500">{c.user.email}</p>
                  </td>
                  <td className="px-5 py-3.5">{c.course.title}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">{formatDateTimeIST(c.issuedAt)}</td>
                  <td className="px-5 py-3.5"><StatusBadge status={c.isRevoked ? 'REVOKED' : 'VALID'} /></td>
                  <td className="px-5 py-3.5 text-right">
                    {!c.isRevoked && (
                      <button
                        type="button"
                        onClick={() => setRevokeTargetId(c.id)}
                        className="text-xs font-semibold text-rose-600 hover:underline"
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={!!revokeTargetId}
        title="Revoke certificate?"
        description="This certificate will no longer be valid when verified publicly. Provide an audited reason below."
        variant="danger"
        confirmLabel="Revoke Certificate"
        loading={revokeMutation.isPending}
        onCancel={() => setRevokeTargetId(null)}
        onConfirm={() => revokeMutation.mutate()}
      >
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reason for revocation (at least 5 characters)..."
          className="w-full rounded-xl border border-slate-300 p-3 text-sm"
        />
      </ConfirmDialog>
    </PortalShell>
  );
}
