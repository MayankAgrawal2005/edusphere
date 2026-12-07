'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  LogOut,
  Menu,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

interface PortalShellProps {
  portalTitle: string;
  sections: NavSection[];
  breadcrumbs: Array<{ label: string; href?: string }>;
  children: React.ReactNode;
}

function getInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}

export function PortalShell({ portalTitle, sections, breadcrumbs, children }: PortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiFetch<{
        notifications: Array<{ id: string; title: string; message: string; isRead: boolean; createdAt: string }>;
        unreadCount: number;
      }>('/notifications'),
    enabled: !!user,
    staleTime: 30_000,
  });

  const markAllRead = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const handleLogout = async () => {
    await logout();
    queryClient.clear();
    router.push('/login');
  };

  const renderNavSections = (isMobile = false) => (
    <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {sections.map((section) => (
        <div key={section.title}>
          {(!collapsed || isMobile) && (
            <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {section.title}
            </p>
          )}
          <div className="space-y-0.5">
            {section.items.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed && !isMobile ? item.label : undefined}
                  onClick={() => isMobile && setMobileOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-all duration-150 ${
                    active
                      ? 'bg-[#0D9488] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-[#F0FDFA] hover:text-[#0F766E] hover:translate-x-0.5'
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#18181B]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden border-r border-slate-200 bg-white transition-all duration-200 md:flex md:flex-col md:sticky md:top-0 md:h-screen ${
          collapsed ? 'w-20' : 'w-[264px]'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-4">
          <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white shadow-xs">
              <GraduationCap className="h-5 w-5" />
            </span>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-base font-bold tracking-tight text-zinc-900">EduSphere</p>
                <p className="truncate text-[11px] font-semibold text-[#0D9488]">{portalTitle}</p>
              </div>
            )}
          </Link>
          <button
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed(!collapsed)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-zinc-900"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderNavSections(false)}

        {/* Fixed Bottom User Profile Card */}
        <div className="shrink-0 border-t border-slate-200 bg-slate-50/70 p-3">
          {!collapsed ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#CCFBF1] text-xs font-bold text-[#0F766E]">
                  {getInitials(user?.fullName)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-zinc-900">{user?.fullName ?? 'Account'}</p>
                  <p className="truncate text-[11px] text-slate-500">{user?.email ?? ''}</p>
                </div>
              </div>
              <button
                type="button"
                title="Sign Out"
                aria-label="Sign Out"
                onClick={() => void handleLogout()}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              title="Sign Out"
              onClick={() => void handleLogout()}
              className="flex w-full items-center justify-center rounded-xl p-2.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-zinc-900/40 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-72 flex-col bg-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <Link href="/" className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D9488] text-white">
                  <GraduationCap className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-base font-bold text-zinc-900">EduSphere</p>
                  <p className="text-[11px] font-semibold text-[#0D9488]">{portalTitle}</p>
                </div>
              </Link>
              <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="p-1.5 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavSections(true)}
            <div className="border-t border-slate-200 p-3">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 truncate text-sm text-slate-500">
              {breadcrumbs.map((b, idx) => (
                <React.Fragment key={b.label}>
                  {idx > 0 && <span className="text-slate-300">/</span>}
                  {b.href ? (
                    <Link href={b.href} className="hover:text-[#0D9488] transition-colors">
                      {b.label}
                    </Link>
                  ) : (
                    <span className="truncate font-semibold text-zinc-900">{b.label}</span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotifOpen(!notifOpen)}
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" />
                {(notifData?.unreadCount ?? 0) > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#0D9488] text-[10px] font-bold text-white">
                    {notifData!.unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="animate-scale-in absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl z-50">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <span className="text-sm font-bold text-zinc-900">Notifications</span>
                    <button
                      type="button"
                      onClick={() => markAllRead.mutate()}
                      className="text-xs font-semibold text-[#0D9488] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                    {notifData?.notifications?.length ? (
                      notifData.notifications.slice(0, 6).map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl p-2.5 text-xs ${
                            n.isRead ? 'bg-white text-slate-600' : 'bg-[#F0FDFA] text-zinc-900 border border-teal-100'
                          }`}
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="mt-0.5 text-slate-600">{n.message}</p>
                        </div>
                      ))
                    ) : (
                      <p className="py-6 text-center text-xs text-slate-500">No notifications yet.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 sm:flex">
              <UserIcon className="h-4 w-4 text-[#0D9488]" />
              <span className="text-xs font-semibold text-zinc-900">{user?.roles[0]?.replace(/_/g, ' ') ?? ''}</span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 animate-fade-in-up">{children}</main>
      </div>
    </div>
  );
}
