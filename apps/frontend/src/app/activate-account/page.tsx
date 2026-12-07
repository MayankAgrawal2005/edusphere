'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { AuthSplitLayout } from '@/components/AuthSplitLayout';
import { LoadingButton } from '@/components/ui/LoadingButton';

function ActivateAccountInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [activated, setActivated] = useState(false);

  const { data: inviteInfo, isLoading } = useQuery({
    queryKey: ['invitation-info', token],
    queryFn: () =>
      apiFetch<{
        valid: boolean;
        status: 'VALID' | 'EXPIRED' | 'USED' | 'INVALID';
        fullName?: string;
        email?: string;
        roleCode?: string;
      }>(`/auth/invitation-info?token=${encodeURIComponent(token)}`, { skipAuthRefresh: true }),
    enabled: !!token,
  });

  const activateMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/auth/accept-invitation', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
        skipAuthRefresh: true,
      }),
    onSuccess: () => {
      setActivated(true);
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Unable to activate your account right now.'
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (password.length < 8) {
      setFormError('Your password must contain at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Your passwords do not match. Please enter the same password in both fields.');
      return;
    }
    activateMutation.mutate();
  };

  if (!token) {
    return (
      <AuthSplitLayout title="Invalid Activation Link" subtitle="No invitation token was found in this URL.">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Please open the exact activation link from your EduSphere staff invitation email, or ask your administrator to resend the invitation.
        </div>
        <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-[#0D9488] hover:underline">
          Go to Sign In →
        </Link>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout
      title="Activate Your Staff Account"
      subtitle="Verify your invitation details and set a secure password."
    >
      {isLoading ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-16 rounded-xl bg-slate-100" />
          <div className="h-11 rounded-xl bg-slate-100" />
          <div className="h-11 rounded-xl bg-slate-100" />
        </div>
      ) : activated ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 text-lg font-bold text-zinc-900">Account Activated</h2>
          <p className="mt-1 text-sm text-slate-700">
            Your EduSphere staff account is now active. You can sign in with your email and new password.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-block rounded-xl bg-[#0D9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F766E]"
          >
            Sign In Now
          </Link>
        </div>
      ) : !inviteInfo?.valid ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-bold">
            {inviteInfo?.status === 'USED'
              ? 'This invitation has already been used.'
              : inviteInfo?.status === 'EXPIRED'
                ? 'This invitation link has expired.'
                : 'This invitation link is invalid.'}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            {inviteInfo?.status === 'USED'
              ? 'You can sign in directly using your email and password.'
              : 'Please contact your platform administrator to send a fresh staff invitation.'}
          </p>
          <Link href="/login" className="mt-4 inline-block text-xs font-bold text-[#0D9488] hover:underline">
            Return to Sign In →
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl border border-teal-200 bg-[#F0FDFA] p-4 text-sm">
            <div className="flex items-center gap-2 font-semibold text-[#0F766E]">
              <ShieldCheck className="h-4 w-4" />
              Invited as {inviteInfo.roleCode?.replace(/_/g, ' ')}
            </div>
            <p className="mt-1 text-xs text-slate-700">
              {inviteInfo.fullName} ({inviteInfo.email})
            </p>
          </div>

          {formError && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label htmlFor="password" className="block text-sm font-semibold text-zinc-900">
              Set Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 py-2.5 pr-10 pl-3.5 text-sm focus:border-[#0D9488] focus:outline-none"
                placeholder="At least 8 characters"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute top-2.5 right-3 text-slate-400 hover:text-zinc-900"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-semibold text-zinc-900">
              Confirm Password
            </label>
            <input
              id="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
              placeholder="Re-enter your password"
            />
          </div>

          <LoadingButton
            type="submit"
            loading={activateMutation.isPending}
            loadingText="Activating Account..."
            className="w-full"
          >
            Activate Account
          </LoadingButton>
        </form>
      )}
    </AuthSplitLayout>
  );
}

export default function ActivateAccountPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-slate-500">Loading...</div>}>
      <ActivateAccountInner />
    </Suspense>
  );
}
