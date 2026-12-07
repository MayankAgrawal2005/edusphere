'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { GraduationCap, Menu, X } from 'lucide-react';
import { useAuth, getRoleHomePath } from '@/lib/auth-context';

export function Navbar() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 glass-surface transition-all">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex items-center gap-2.5 text-zinc-900 focus:outline-none">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D9488] text-white shadow-xs transition-transform duration-200 group-hover:scale-105">
            <GraduationCap className="h-5 w-5" />
          </span>
          <span className="text-xl font-extrabold tracking-tight">EduSphere</span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          <Link href="/" className="text-[14px] font-semibold text-slate-600 hover:text-[#0D9488] transition-colors">
            Home
          </Link>
          <Link href="/courses" className="text-[14px] font-semibold text-slate-600 hover:text-[#0D9488] transition-colors">
            Explore Courses
          </Link>
          <Link href="/#categories" className="text-[14px] font-semibold text-slate-600 hover:text-[#0D9488] transition-colors">
            Categories
          </Link>
          <Link href="/#how-it-works" className="text-[14px] font-semibold text-slate-600 hover:text-[#0D9488] transition-colors">
            How It Works
          </Link>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <Link
                href={getRoleHomePath(user.roles)}
                className="rounded-xl bg-[#0D9488] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#0F766E] transition-colors"
              >
                Go to Dashboard
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-xl px-3.5 py-2 text-sm font-semibold text-zinc-900 hover:bg-slate-100 transition-colors"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="rounded-xl bg-[#0D9488] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#0F766E] transition-colors"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          aria-label="Toggle navigation menu"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="animate-fade-in-up border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            <Link href="/" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-zinc-900">
              Home
            </Link>
            <Link href="/courses" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-zinc-900">
              Explore Courses
            </Link>
            <Link href="/#categories" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-zinc-900">
              Categories
            </Link>
            <Link href="/#how-it-works" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-zinc-900">
              How It Works
            </Link>
            <hr className="border-slate-200" />
            {user ? (
              <Link
                href={getRoleHomePath(user.roles)}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl bg-[#0D9488] px-4 py-2.5 text-center text-sm font-semibold text-white"
              >
                Go to Dashboard
              </Link>
            ) : (
              <div className="flex flex-col gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-zinc-900"
                >
                  Login
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl bg-[#0D9488] px-4 py-2.5 text-center text-sm font-semibold text-white"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
