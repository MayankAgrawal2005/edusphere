'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';

export default function AdminStaffAllocationPage() {
  const queryClient = useQueryClient();
  const [courseId, setCourseId] = useState('');
  const [staffUserId, setStaffUserId] = useState('');
  const [roleCode, setRoleCode] = useState<'INSTRUCTOR' | 'ASSESSOR' | 'COURSE_AUTHOR'>('INSTRUCTOR');

  const { data: coursesData } = useQuery({
    queryKey: ['admin-all-courses-alloc'],
    queryFn: () => apiFetch<{ courses: Array<{ id: string; title: string }> }>('/courses?scope=admin'),
  });

  const activeCourseId = courseId || coursesData?.courses[0]?.id || '';

  const { data: staffData } = useQuery({
    queryKey: ['admin-staff-alloc'],
    queryFn: () =>
      apiFetch<{
        staffUsers: Array<{ id: string; fullName: string; email: string; isActive: boolean; roles: Array<{ role: { code: string } }> }>;
      }>('/admin/staff'),
  });

  const { data: courseDetail } = useQuery({
    queryKey: ['admin-course-alloc-detail', activeCourseId],
    queryFn: () =>
      apiFetch<{
        course: {
          staffAssignments: Array<{ id: string; roleCode: string; user: { fullName: string; email: string } }>;
        };
      }>(`/admin/courses/${activeCourseId}/review-detail`),
    enabled: !!activeCourseId,
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>(`/admin/courses/${activeCourseId}/assign-staff`, {
        method: 'POST',
        body: JSON.stringify({ userId: staffUserId, roleCode }),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['admin-course-alloc-detail', activeCourseId] });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Assignment failed.'),
  });

  const removeMutation = useMutation({
    mutationFn: (assignmentId: string) =>
      apiFetch<{ message: string }>(`/admin/courses/${activeCourseId}/staff/${assignmentId}`, {
        method: 'DELETE',
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['admin-course-alloc-detail', activeCourseId] });
    },
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Staff Allocation' }]}
    >
      <PageHeader
        title="Course Staff Allocation"
        description="Assign instructors and assessors to specific courses."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-zinc-900">Assign Staff to Course</h2>
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Course</label>
            <select
              value={activeCourseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              {(coursesData?.courses ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Role</label>
            <select
              value={roleCode}
              onChange={(e) => setRoleCode(e.target.value as 'INSTRUCTOR' | 'ASSESSOR' | 'COURSE_AUTHOR')}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              <option value="INSTRUCTOR">Instructor</option>
              <option value="ASSESSOR">Assessor</option>
              <option value="COURSE_AUTHOR">Co-Author</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-900">Staff Member</label>
            <select
              value={staffUserId}
              onChange={(e) => setStaffUserId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              <option value="">Select staff member...</option>
              {(staffData?.staffUsers ?? [])
                .filter((u) => u.isActive)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.email}) — {u.roles.map((r) => r.role.code).join(', ')}
                  </option>
                ))}
            </select>
          </div>
          <LoadingButton
            type="button"
            disabled={!activeCourseId || !staffUserId}
            loading={assignMutation.isPending}
            loadingText="Assigning..."
            onClick={() => assignMutation.mutate()}
          >
            Assign to Course
          </LoadingButton>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-zinc-900">Current Course Staff</h2>
          <div className="mt-4 space-y-3">
            {(courseDetail?.course.staffAssignments ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No staff assigned to this course yet.</p>
            ) : (
              courseDetail!.course.staffAssignments.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5 text-sm">
                  <div>
                    <p className="font-semibold text-zinc-900">{a.user.fullName}</p>
                    <p className="text-xs text-slate-500">{a.user.email} · {a.roleCode}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMutation.mutate(a.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
