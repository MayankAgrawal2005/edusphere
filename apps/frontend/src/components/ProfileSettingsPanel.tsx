'use client';

import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { LoadingButton } from './ui/LoadingButton';

export function ProfileSettingsPanel() {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [headline, setHeadline] = useState(user?.profile?.headline ?? '');
  const [bio, setBio] = useState(user?.profile?.bio ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const updateProfile = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, headline, bio }),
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
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-bold text-zinc-900">Profile Details</h2>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Full Name</label>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Headline</label>
          <input
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Bio</label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
          />
        </div>
        <LoadingButton
          type="button"
          loading={updateProfile.isPending}
          loadingText="Saving Changes..."
          onClick={() => updateProfile.mutate()}
        >
          Save Profile
        </LoadingButton>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-bold text-zinc-900">Change Password</h2>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Current Password</label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">New Password</label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
          />
        </div>
        <LoadingButton
          type="button"
          variant="secondary"
          loading={changePwd.isPending}
          loadingText="Updating Password..."
          onClick={() => changePwd.mutate()}
        >
          Update Password
        </LoadingButton>
      </div>
    </div>
  );
}
