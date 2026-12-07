'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { AuthUser, getRoleHomePath, useAuth } from '@/lib/auth-context';
import { AuthSplitLayout } from '@/components/AuthSplitLayout';
import { LoadingButton } from '@/components/ui/LoadingButton';

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Please enter your email address.')
    .email('Please enter a valid email address, such as name@example.com.'),
  password: z.string().min(1, 'Please enter your password.'),
});

type LoginForm = z.infer<typeof loginSchema>;

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUser } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginForm) => {
    setServerError(null);
    try {
      const data = await apiFetch<{ user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
        skipAuthRefresh: true,
      });
      setUser(data.user);
      toast.success(`Welcome back, ${data.user.fullName}!`);
      const redirect = searchParams.get('redirect');
      router.push(redirect || getRoleHomePath(data.user.roles));
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to sign in right now. Please try again.';
      setServerError(msg);
    }
  };

  return (
    <AuthSplitLayout
      title="Sign in to your account"
      subtitle="Continue your courses, assessments, and evaluations."
    >
      {serverError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm font-semibold text-zinc-900">
            Email address
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            {...register('email')}
            aria-invalid={!!errors.email}
            className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
              errors.email
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-slate-300 focus:border-[#0D9488] focus:ring-teal-500/20'
            }`}
            placeholder="name@example.com"
          />
          {errors.email && <p className="mt-1 text-xs font-medium text-rose-600">{errors.email.message}</p>}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="block text-sm font-semibold text-zinc-900">
              Password
            </label>
            <Link href="/forgot-password" className="text-xs font-semibold text-[#0D9488] hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              {...register('password')}
              aria-invalid={!!errors.password}
              className={`w-full rounded-xl border py-2.5 pr-10 pl-3.5 text-sm focus:outline-none focus:ring-2 ${
                errors.password
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                  : 'border-slate-300 focus:border-[#0D9488] focus:ring-teal-500/20'
              }`}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword(!showPassword)}
              className="absolute top-2.5 right-3 text-slate-400 hover:text-zinc-900"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1 text-xs font-medium text-rose-600">{errors.password.message}</p>}
        </div>

        <LoadingButton
          type="submit"
          loading={isSubmitting}
          loadingText="Signing In..."
          className="w-full"
        >
          Sign In
        </LoadingButton>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        New to EduSphere?{' '}
        <Link href="/register" className="font-semibold text-[#0D9488] hover:underline">
          Create a learner account
        </Link>
      </p>
    </AuthSplitLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-slate-500">Loading...</div>}>
      <LoginFormInner />
    </Suspense>
  );
}
