'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Mail, RefreshCw, UserPlus, X } from 'lucide-react';
import { formatDateTimeIST } from '@edusphere/shared';
import { ApiClientError, apiFetch } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { SearchInput } from '@/components/ui/SearchInput';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface StaffUser {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  createdAt: string;
  roles: Array<{ role: { code: string; name: string } }>;
  courseStaffAssignments: Array<{ id: string; course: { id: string; title: string } }>;
}

interface InvitationItem {
  id: string;
  email: string;
  fullName: string;
  roleCode: string;
  acceptedAt?: string | null;
  expiresAt: string;
  createdAt: string;
  invitedBy: { fullName: string };
}

export default function AdminStaffPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'INSTRUCTOR' | 'COURSE_AUTHOR' | 'ASSESSOR'>('INSTRUCTOR');
  const [toggleTarget, setToggleTarget] = useState<StaffUser | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-staff', search, roleFilter],
    queryFn: () =>
      apiFetch<{ staffUsers: StaffUser[]; invitations: InvitationItem[] }>(
        `/admin/staff?${new URLSearchParams({
          ...(search ? { search } : {}),
          ...(roleFilter ? { role: roleFilter } : {}),
        }).toString()}`
      ),
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/staff/invitations', {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail, fullName: inviteName, roleCode: inviteRole }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setModalOpen(false);
      setInviteName('');
      setInviteEmail('');
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.staff });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.staffAlloc });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to send invitation.');
    },
  });

  const resendMutation = useMutation({
    mutationFn: (invitationId: string) =>
      apiFetch<{ message: string }>(`/staff/invitations/${invitationId}/resend`, { method: 'POST' }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['admin-staff'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Resend failed.'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      apiFetch<{ message: string }>(`/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: (res, vars) => {
      queryClient.setQueryData<{ staffUsers: StaffUser[]; invitations: InvitationItem[] }>(
        ['admin-staff', search, roleFilter],
        (prev) =>
          prev
            ? {
                ...prev,
                staffUsers: prev.staffUsers.map((u) =>
                  u.id === vars.userId ? { ...u, isActive: vars.isActive } : u
                ),
              }
            : prev
      );
      toast.success(res.message);
      setToggleTarget(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.staff });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.staffAlloc });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Status update failed.'),
  });

  const getInvitationStatus = (inv: InvitationItem) => {
    if (inv.acceptedAt) return 'ACTIVATED';
    if (new Date(inv.expiresAt) < new Date()) return 'EXPIRED';
    return 'PENDING';
  };

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Staff Management' }]}
    >
      <PageHeader
        title="Staff Management"
        description="Invite instructors, course authors, and assessors, and manage active staff permissions."
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E]"
          >
            <UserPlus className="h-4 w-4" />
            Add Staff
          </button>
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <SearchInput value={search} onChange={setSearch} placeholder="Search staff by name or email..." className="flex-1" />
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
        >
          <option value="">All Staff Roles</option>
          <option value="INSTRUCTOR">Instructor</option>
          <option value="COURSE_AUTHOR">Course Author</option>
          <option value="ASSESSOR">Assessor</option>
          <option value="ADMIN">Administrator</option>
        </select>
      </div>

      {isLoading ? (
        <SkeletonTable rows={5} cols={6} />
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load staff list.'}
          onRetry={() => void refetch()}
        />
      ) : (data?.staffUsers ?? []).length === 0 ? (
        <EmptyState
          title="No staff members match your filters"
          description="Invite a new instructor, course author, or assessor to get started."
        />
      ) : (
        <div className="space-y-8">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Staff Member</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Assigned Courses</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Joined</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data!.staffUsers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-zinc-900">{s.fullName}</p>
                      <p className="text-xs text-slate-500">{s.email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-1">
                        {s.roles.map((r) => (
                          <StatusBadge key={r.role.code} status="ACTIVE" label={r.role.name} />
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-600">
                      {s.courseStaffAssignments.length > 0
                        ? s.courseStaffAssignments.map((a) => a.course.title).join(', ')
                        : 'None assigned'}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={s.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500">{formatDateTimeIST(s.createdAt)}</td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setToggleTarget(s)}
                        className="text-xs font-semibold text-[#0D9488] hover:underline"
                      >
                        {s.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Staff Invitations Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-4 flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#0D9488]" />
              <h2 className="text-base font-bold text-zinc-900">Staff Invitations</h2>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Invitee</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Invitation Status</th>
                  <th className="px-5 py-3">Expires</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data!.invitations.map((inv) => {
                  const st = getInvitationStatus(inv);
                  return (
                    <tr key={inv.id}>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-zinc-900">{inv.fullName}</p>
                        <p className="text-xs text-slate-500">{inv.email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium">{inv.roleCode.replace(/_/g, ' ')}</td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={st} />
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">{formatDateTimeIST(inv.expiresAt)}</td>
                      <td className="px-5 py-3.5 text-right">
                        {!inv.acceptedAt && (
                          <button
                            type="button"
                            disabled={resendMutation.isPending}
                            onClick={() => resendMutation.mutate(inv.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Resend
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Staff Modal */}
      {modalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/45 px-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-zinc-900">Invite Staff Member</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-zinc-900">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              They will receive a secure activation link at their email address to set their password.
            </p>
            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-900">Full Name</label>
                <input
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g., Ananya Verma"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-900">Email Address</label>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-900">Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'INSTRUCTOR' | 'COURSE_AUTHOR' | 'ASSESSOR')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                >
                  <option value="INSTRUCTOR">Instructor</option>
                  <option value="COURSE_AUTHOR">Course Author</option>
                  <option value="ASSESSOR">Assessor</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <LoadingButton
                  type="button"
                  loading={inviteMutation.isPending}
                  loadingText="Sending Invitation..."
                  onClick={() => inviteMutation.mutate()}
                >
                  Send Invitation
                </LoadingButton>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!toggleTarget}
        title={toggleTarget?.isActive ? 'Deactivate staff account?' : 'Activate staff account?'}
        description={
          toggleTarget?.isActive
            ? `${toggleTarget.fullName} will immediately lose access to protected portals and active sessions will be revoked.`
            : `${toggleTarget?.fullName} will regain access to EduSphere.`
        }
        variant={toggleTarget?.isActive ? 'danger' : 'primary'}
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
        loading={toggleStatusMutation.isPending}
        onCancel={() => setToggleTarget(null)}
        onConfirm={() =>
          toggleTarget &&
          toggleStatusMutation.mutate({ userId: toggleTarget.id, isActive: !toggleTarget.isActive })
        }
      />
    </PortalShell>
  );
}
