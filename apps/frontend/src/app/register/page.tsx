'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { AuthUser, useAuth } from '@/lib/auth-context';
import { AuthSplitLayout } from '@/components/AuthSplitLayout';
import { LoadingButton } from '@/components/ui/LoadingButton';

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Please enter your full name (at least 2 characters).'),
    email: z
      .string()
      .trim()
      .min(1, 'Please enter your email address.')
      .email('Please enter a valid email address, such as name@example.com.'),
    password: z.string().min(8, 'Your password must contain at least 8 characters.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Your passwords do not match. Please enter the same password in both fields.',
  });

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (values: RegisterForm) => {
    setServerError(null);
    try {
      const data = await apiFetch<{ user: AuthUser; message: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
        skipAuthRefresh: true,
      });
      setUser(data.user);
      toast.success(data.message);
      router.push('/learner');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
        if (err.fieldErrors) {
          Object.entries(err.fieldErrors).forEach(([field, msgs]) => {
            if (msgs[0]) setError(field as keyof RegisterForm, { message: msgs[0] });
          });
        }
      } else {
        setServerError('Unable to create your account right now. Please try again.');
      }
    }
  };

  return (
    <AuthSplitLayout
      title="Create your learner account"
      subtitle="Enroll in structured courses and earn verified certificates."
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
          <label htmlFor="fullName" className="block text-sm font-semibold text-zinc-900">
            Full name
          </label>
          <input
            id="fullName"
            type="text"
            {...register('fullName')}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
            placeholder="Aarav Sharma"
          />
          {errors.fullName && <p className="mt-1 text-xs font-medium text-rose-600">{errors.fullName.message}</p>}
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-semibold text-zinc-900">
            Email address
          </label>
          <input
            id="email"
            type="email"
            {...register('email')}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
            placeholder="name@example.com"
          />
          {errors.email && <p className="mt-1 text-xs font-medium text-rose-600">{errors.email.message}</p>}
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-semibold text-zinc-900">
            Password
          </label>
          <div className="relative mt-1.5">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              {...register('password')}
              className="w-full rounded-xl border border-slate-300 py-2.5 pr-10 pl-3.5 text-sm focus:border-[#0D9488] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute top-2.5 right-3 text-slate-400 hover:text-zinc-900"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Must be at least 8 characters.</p>
          {errors.password && <p className="mt-1 text-xs font-medium text-rose-600">{errors.password.message}</p>}
        </div>

        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-semibold text-zinc-900">
            Confirm password
          </label>
          <input
            id="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            {...register('confirmPassword')}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
          />
          {errors.confirmPassword && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.confirmPassword.message}</p>
          )}
        </div>

        <LoadingButton
          type="submit"
          loading={isSubmitting}
          loadingText="Creating Account..."
          className="w-full"
        >
          Create Account
        </LoadingButton>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link href="/login" className="font-semibold text-[#0D9488] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthSplitLayout>
  );
}
