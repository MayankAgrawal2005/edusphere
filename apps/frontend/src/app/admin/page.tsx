'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Activity, BookCheck, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalLayout, NavItem } from '@/components/PortalLayout';

const adminNav: NavItem[] = [
  { label: 'Overview & Governance', href: '/admin', icon: <ShieldCheck className="h-4 w-4" /> },
];

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState('INSTRUCTOR');

  const { data: overview } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () =>
      apiFetch<{
        metrics: {
          totalUsers: number;
          activeUsers: number;
          totalCourses: number;
          publishedCourses: number;
          pendingReviewCourses: number;
          totalEnrollments: number;
          issuedCertificates: number;
          failedJobs: number;
        };
      }>('/admin/overview'),
  });

  const { data: usersData } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () =>
      apiFetch<{
        users: Array<{
          id: string;
          email: string;
          fullName: string;
          isActive: boolean;
          roles: Array<{ role: { code: string } }>;
        }>;
      }>('/users'),
  });

  const { data: coursesData } = useQuery({
    queryKey: ['admin-courses'],
    queryFn: () =>
      apiFetch<{ courses: Array<{ id: string; title: string; status: string }> }>('/courses?scope=admin'),
  });

  const { data: failedJobsData } = useQuery({
    queryKey: ['admin-failed-jobs'],
    queryFn: () =>
      apiFetch<{ jobs: Array<{ id: string; jobName: string; errorMessage: string; resolvedAt?: string | null }> }>(
        '/admin/failed-jobs'
      ),
  });

  const reviewCourse = useMutation({
    mutationFn: ({ courseId, decision }: { courseId: string; decision: 'PUBLISH' | 'REQUEST_CHANGES' | 'ARCHIVE' }) =>
      apiFetch<{ message: string }>(`/admin/courses/${courseId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['admin-courses'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Action failed.'),
  });

  const toggleUser = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      apiFetch<{ message: string }>(`/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Action failed.'),
  });

  const inviteStaff = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/staff/invitations', {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail, fullName: inviteName, roleCode: inviteRole }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setInviteEmail('');
      setInviteName('');
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Invitation failed.'),
  });

  const retryJob = useMutation({
    mutationFn: (jobId: string) =>
      apiFetch<{ message: string }>(`/admin/failed-jobs/${jobId}/retry`, { method: 'POST' }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['admin-failed-jobs'] });
    },
  });

  const m = overview?.metrics;

  return (
    <PortalLayout
      portalTitle="Administrator Portal"
      navItems={adminNav}
      breadcrumbs={[{ label: 'Admin' }, { label: 'Platform Overview' }]}
    >
      <h1 className="text-2xl font-bold text-slate-900">Platform Administration</h1>
      <p className="mt-1 text-sm text-slate-600">Manage users, course publishing approvals, and system operations.</p>

      {m && (
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Total Users</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{m.totalUsers}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Published Courses</p>
            <p className="mt-1 text-2xl font-bold text-indigo-600">{m.publishedCourses}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Total Enrollments</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">{m.totalEnrollments}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Issued Certificates</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{m.issuedCertificates}</p>
          </div>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Course Review Queue */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <BookCheck className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Course Governance</h2>
          </div>
          <div className="mt-4 space-y-3">
            {(coursesData?.courses ?? []).map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{c.title}</p>
                  <p className="text-xs text-slate-500">{c.status}</p>
                </div>
                <div className="flex gap-2">
                  {c.status === 'IN_REVIEW' && (
                    <button
                      type="button"
                      onClick={() => reviewCourse.mutate({ courseId: c.id, decision: 'PUBLISH' })}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Approve & Publish
                    </button>
                  )}
                  {c.status === 'PUBLISHED' && (
                    <button
                      type="button"
                      onClick={() => reviewCourse.mutate({ courseId: c.id, decision: 'ARCHIVE' })}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                      Archive
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Invite Staff */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Invite Staff Member</h2>
          </div>
          <input
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            placeholder="Full name"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="staff@edusphere.test"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="INSTRUCTOR">Instructor</option>
            <option value="COURSE_AUTHOR">Course Author</option>
            <option value="ASSESSOR">Assessor</option>
          </select>
          <button
            type="button"
            disabled={inviteStaff.isPending}
            onClick={() => inviteStaff.mutate()}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Send Staff Invitation
          </button>
        </div>
      </div>

      {/* User Management */}
      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">User Management</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(usersData?.users ?? []).map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{u.fullName}</td>
                  <td className="px-4 py-2.5 text-slate-600">{u.email}</td>
                  <td className="px-4 py-2.5 text-xs">{u.roles.map((r) => r.role.code).join(', ')}</td>
                  <td className="px-4 py-2.5 text-xs">{u.isActive ? 'Active' : 'Inactive'}</td>
                  <td className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => toggleUser.mutate({ userId: u.id, isActive: !u.isActive })}
                      className="text-xs font-medium text-indigo-600 hover:underline"
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Failed Jobs */}
      {(failedJobsData?.jobs ?? []).length > 0 && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-semibold text-slate-900">Failed Background Jobs</h2>
          </div>
          <div className="mt-3 space-y-2">
            {failedJobsData!.jobs.map((j) => (
              <div key={j.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-xs">
                <div>
                  <p className="font-semibold">{j.jobName}</p>
                  <p className="text-slate-600">{j.errorMessage}</p>
                </div>
                {!j.resolvedAt && (
                  <button
                    type="button"
                    onClick={() => retryJob.mutate(j.id)}
                    className="inline-flex items-center gap-1 rounded bg-indigo-600 px-3 py-1.5 font-semibold text-white"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
