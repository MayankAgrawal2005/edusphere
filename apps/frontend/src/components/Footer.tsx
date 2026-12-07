import Link from 'next/link';
import { GraduationCap } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="col-span-1 md:col-span-2">
            <Link href="/" className="flex items-center gap-2.5 text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <GraduationCap className="h-4 w-4" />
              </span>
              <span className="text-base font-semibold">EduSphere</span>
            </Link>
            <p className="mt-3 max-w-md text-sm text-slate-600">
              A structured learning management platform built for practical mastery, transparent
              rubric-based evaluation, and verifiable course certificates.
            </p>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Platform</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li><Link href="/courses" className="hover:text-indigo-600">Explore Courses</Link></li>
              <li><Link href="/#categories" className="hover:text-indigo-600">Categories</Link></li>
              <li><Link href="/#how-it-works" className="hover:text-indigo-600">How It Works</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Account</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li><Link href="/login" className="hover:text-indigo-600">Sign In</Link></li>
              <li><Link href="/register" className="hover:text-indigo-600">Create Learner Account</Link></li>
              <li><Link href="/forgot-password" className="hover:text-indigo-600">Reset Password</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-10 border-t border-slate-200 pt-6 text-xs text-slate-500">
          © {new Date().getFullYear()} EduSphere Learning Platform. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
