'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg';
}

export function LoadingButton({
  loading = false,
  loadingText,
  variant = 'primary',
  size = 'md',
  children,
  disabled,
  className = '',
  ...rest
}: LoadingButtonProps) {
  const variants = {
    primary: 'bg-[#0D9488] text-white hover:bg-[#0F766E] shadow-xs hover:shadow-sm',
    secondary: 'bg-zinc-900 text-white hover:bg-zinc-800 shadow-xs hover:shadow-sm',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-xs hover:shadow-sm',
    outline: 'border border-slate-300 bg-white text-zinc-900 hover:bg-slate-50 hover:border-slate-400',
  };
  const sizes = {
    sm: 'px-3.5 py-2 text-xs rounded-xl',
    md: 'px-4.5 py-2.5 text-sm rounded-xl',
    lg: 'px-6 py-3 text-sm rounded-xl',
  };

  return (
    <button
      disabled={disabled || loading}
      className={`btn-press inline-flex items-center justify-center gap-2 font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30 disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      <span>{loading && loadingText ? loadingText : children}</span>
    </button>
  );
}
