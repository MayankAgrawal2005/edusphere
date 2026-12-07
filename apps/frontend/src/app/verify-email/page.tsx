'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, XCircle } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { AuthSplitLayout } from '@/components/AuthSplitLayout';

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Verification token is missing.');
      return;
    }
    apiFetch<{ message: string }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
      skipAuthRefresh: true,
    })
      .then((res) => {
        setStatus('success');
        setMessage(res.message);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof ApiClientError ? err.message : 'Unable to verify email.');
      });
  }, [token]);

  return (
    <AuthSplitLayout title="Email Verification" subtitle="Confirming your EduSphere email address.">
      {status === 'loading' ? (
        <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
      ) : status === 'success' ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <p className="mt-3 text-sm font-semibold text-zinc-900">{message}</p>
          <Link
            href="/login"
            className="mt-4 inline-block rounded-xl bg-[#0D9488] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Continue to Sign In
          </Link>
        </div>
      ) : (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <XCircle className="mx-auto h-10 w-10 text-rose-600" />
          <p className="mt-3 text-sm font-semibold text-rose-900">{message}</p>
          <Link href="/login" className="mt-4 inline-block text-sm font-semibold text-[#0D9488] hover:underline">
            Go to Sign In
          </Link>
        </div>
      )}
    </AuthSplitLayout>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-slate-500">Loading...</div>}>
      <VerifyEmailInner />
    </Suspense>
  );
}
