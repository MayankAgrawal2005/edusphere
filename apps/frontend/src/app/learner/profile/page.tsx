'use client';

import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { PortalLayout } from '@/components/PortalLayout';
import { learnerNav } from '@/components/learner-nav';

export default function LearnerProfilePage() {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [headline, setHeadline] = useState(user?.profile?.headline ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const updateProfile = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, headline }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void refreshUser();
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Update failed.'),
  });

  const changePwd = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setCurrentPassword('');
      setNewPassword('');
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Password update failed.'),
  });

  return (
    <PortalLayout
      portalTitle="Learner Portal"
      navItems={learnerNav}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Profile' }]}
    >
      <h1 className="text-2xl font-bold text-slate-900">Profile & Security</h1>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Profile Details</h2>
          <div>
            <label className="block text-xs font-medium text-slate-700">Full Name</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Headline</label>
            <input
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            disabled={updateProfile.isPending}
            onClick={() => updateProfile.mutate()}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Save Profile
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
          <div>
            <label className="block text-xs font-medium text-slate-700">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">New Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            disabled={changePwd.isPending}
            onClick={() => changePwd.mutate()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            Update Password
          </button>
        </div>
      </div>
    </PortalLayout>
  );
}
