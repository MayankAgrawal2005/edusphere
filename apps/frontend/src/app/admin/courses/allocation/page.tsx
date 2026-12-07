'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  BookOpen,
  ClipboardCheck,
  Eye,
  FileText,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SkeletonCard } from '@/components/ui/Skeleton';

interface StaffUserSummary {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  isEmailVerified: boolean;
  roles: Array<{ role: { code: string; name?: string } }>;
  _count?: { courseStaffAssignments?: number };
}

interface StaffAssignmentItem {
  id: string;
  roleCode: 'INSTRUCTOR' | 'ASSESSOR' | 'COURSE_AUTHOR';
  assignedAt: string;
  user: StaffUserSummary;
}

interface CourseDetailResponse {
  course: {
    id: string;
    title: string;
    status: string;
    thumbnailUrl?: string | null;
    category: { name: string };
    author: StaffUserSummary;
    staffAssignments: StaffAssignmentItem[];
    topics: Array<{ id: string; lessons: Array<{ id: string }> }>;
    assessments: Array<{ id: string }>;
    assignments: Array<{ id: string }>;
    _count: { enrollments: number };
  };
}

interface StaffDetailResponse {
  staff: {
    id: string;
    fullName: string;
    email: string;
    isActive: boolean;
    isEmailVerified: boolean;
    createdAt: string;
    lastLoginAt?: string | null;
    roles: Array<{ role: { code: string; name: string } }>;
    authoredCourses: Array<{ id: string; title: string; status: string; _count: { enrollments: number } }>;
    courseStaffAssignments: Array<{
      id: string;
      roleCode: string;
      assignedAt: string;
      course: { id: string; title: string; status: string; _count: { enrollments: number } };
    }>;
  };
  workload: {
    authoredCoursesCount: number;
    assignedCoursesCount: number;
    enrolledLearnersCount: number;
    pendingSubmissionsCount: number;
    gradedSubmissionsCount: number;
  };
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function AdminStaffAllocationInner() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [courseId, setCourseId] = useState(searchParams.get('courseId') ?? '');
  const [staffUserId, setStaffUserId] = useState('');
  const [roleCode, setRoleCode] = useState<'INSTRUCTOR' | 'ASSESSOR'>('INSTRUCTOR');
  const [removeTarget, setRemoveTarget] = useState<StaffAssignmentItem | null>(null);
  const [drawerUserId, setDrawerUserId] = useState<string | null>(null);

  const { data: coursesData, isLoading: coursesLoading } = useQuery({
    queryKey: ['admin-all-courses-alloc'],
    queryFn: () => apiFetch<{ courses: Array<{ id: string; title: string }> }>('/courses?scope=admin'),
  });

  const activeCourseId = courseId || coursesData?.courses[0]?.id || '';

  useEffect(() => {
    const paramCourse = searchParams.get('courseId');
    if (paramCourse) setCourseId(paramCourse);
  }, [searchParams]);

  const { data: staffData, isLoading: staffLoading } = useQuery({
    queryKey: ['admin-staff-alloc'],
    queryFn: () => apiFetch<{ staffUsers: StaffUserSummary[] }>('/admin/staff'),
  });

  const { data: courseDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['admin-course-alloc-detail', activeCourseId],
    queryFn: () => apiFetch<CourseDetailResponse>(`/admin/courses/${activeCourseId}/review-detail`),
    enabled: !!activeCourseId,
  });

  const { data: staffDrawerData, isLoading: drawerLoading } = useQuery({
    queryKey: ['admin-staff-detail-drawer', drawerUserId],
    queryFn: () => apiFetch<StaffDetailResponse>(`/admin/staff/${drawerUserId}`),
    enabled: !!drawerUserId,
  });

  const eligibleStaff = useMemo(() => {
    const assignedIdsForRole = new Set(
      (courseDetail?.course.staffAssignments ?? [])
        .filter((a) => a.roleCode === roleCode)
        .map((a) => a.user.id)
    );
    return (staffData?.staffUsers ?? []).filter(
      (u) =>
        u.isActive &&
        u.isEmailVerified &&
        u.roles.some((r) => r.role.code === roleCode) &&
        !assignedIdsForRole.has(u.id)
    );
  }, [staffData, roleCode, courseDetail]);

  const assignMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ assignment: StaffAssignmentItem; message: string }>(
        `/admin/courses/${activeCourseId}/assign-staff`,
        {
          method: 'POST',
          body: JSON.stringify({ userId: staffUserId, roleCode }),
        }
      ),
    onSuccess: (res) => {
      toast.success(res.message);
      setStaffUserId('');
      queryClient.setQueryData<CourseDetailResponse>(
        ['admin-course-alloc-detail', activeCourseId],
        (prev) =>
          prev
            ? {
                ...prev,
                course: {
                  ...prev.course,
                  staffAssignments: [res.assignment, ...prev.course.staffAssignments],
                },
              }
            : prev
      );
      void queryClient.invalidateQueries({ queryKey: ['admin-course-alloc-detail', activeCourseId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-staff-alloc'] });
    },
    onError: (err) =>
      toast.error(err instanceof ApiClientError ? err.message : 'Staff assignment failed.'),
  });

  const removeMutation = useMutation({
    mutationFn: (assignmentId: string) =>
      apiFetch<{ removedAssignmentId: string; warning?: string | null; message: string }>(
        `/admin/courses/${activeCourseId}/staff/${assignmentId}`,
        { method: 'DELETE' }
      ),
    onSuccess: (res) => {
      queryClient.setQueryData<CourseDetailResponse>(
        ['admin-course-alloc-detail', activeCourseId],
        (prev) =>
          prev
            ? {
                ...prev,
                course: {
                  ...prev.course,
                  staffAssignments: prev.course.staffAssignments.filter(
                    (a) => a.id !== res.removedAssignmentId
                  ),
                },
              }
            : prev
      );
      setRemoveTarget(null);
      toast.success(res.message);
      if (res.warning) {
        toast.warning(res.warning, { duration: 7000 });
      }
      void queryClient.invalidateQueries({ queryKey: ['admin-course-alloc-detail', activeCourseId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-staff-alloc'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-course-review', activeCourseId] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : 'Unable to remove staff assignment.');
    },
  });

  const course = courseDetail?.course;
  const instructors = (course?.staffAssignments ?? []).filter((a) => a.roleCode === 'INSTRUCTOR');
  const assessors = (course?.staffAssignments ?? []).filter((a) => a.roleCode === 'ASSESSOR');
  const lessonsCount = (course?.topics ?? []).reduce((sum, t) => sum + t.lessons.length, 0);

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Staff Allocation' }]}
    >
      <PageHeader
        title="Course Staff Allocation"
        description="Assign role-verified instructors and assessors to courses while keeping course ownership separate."
      />

      {/* Course Selector & Summary */}
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="w-full md:max-w-md">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Select Course
            </label>
            <select
              value={activeCourseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setStaffUserId('');
              }}
              disabled={coursesLoading}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-zinc-900 focus:border-[#0D9488] focus:outline-none"
            >
              {(coursesData?.courses ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          {course && <StatusBadge status={course.status} />}
        </div>

        {detailLoading ? (
          <div className="mt-5">
            <SkeletonCard />
          </div>
        ) : course ? (
          <div className="mt-5 flex flex-col gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              {course.thumbnailUrl ? (
                <img
                  src={course.thumbnailUrl}
                  alt={course.title}
                  className="h-16 w-24 rounded-xl object-cover border border-slate-200"
                />
              ) : (
                <div className="flex h-16 w-24 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488] border border-teal-100">
                  <BookOpen className="h-6 w-6" />
                </div>
              )}
              <div>
                <p className="text-base font-bold text-zinc-900">{course.title}</p>
                <p className="text-xs text-slate-500">
                  {course.category.name} · Primary Author: <span className="font-semibold text-zinc-800">{course.author.fullName}</span>
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-center">
              <div className="rounded-xl bg-white px-3 py-2 border border-slate-200">
                <p className="text-xs text-slate-500 flex items-center justify-center gap-1">
                  <Users className="h-3.5 w-3.5 text-[#0D9488]" /> Learners
                </p>
                <p className="mt-0.5 text-sm font-bold text-zinc-900">{course._count.enrollments}</p>
              </div>
              <div className="rounded-xl bg-white px-3 py-2 border border-slate-200">
                <p className="text-xs text-slate-500 flex items-center justify-center gap-1">
                  <BookOpen className="h-3.5 w-3.5 text-[#0D9488]" /> Lessons
                </p>
                <p className="mt-0.5 text-sm font-bold text-zinc-900">{lessonsCount}</p>
              </div>
              <div className="rounded-xl bg-white px-3 py-2 border border-slate-200">
                <p className="text-xs text-slate-500 flex items-center justify-center gap-1">
                  <ClipboardCheck className="h-3.5 w-3.5 text-[#0D9488]" /> Assessments
                </p>
                <p className="mt-0.5 text-sm font-bold text-zinc-900">{course.assessments.length}</p>
              </div>
              <div className="rounded-xl bg-white px-3 py-2 border border-slate-200">
                <p className="text-xs text-slate-500 flex items-center justify-center gap-1">
                  <FileText className="h-3.5 w-3.5 text-[#0D9488]" /> Assignments
                </p>
                <p className="mt-0.5 text-sm font-bold text-zinc-900">{course.assignments.length}</p>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Assign Staff Form */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4 h-fit">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0D9488]" />
            <h2 className="text-base font-bold text-zinc-900">Assign Eligible Staff</h2>
          </div>
          <p className="text-xs text-slate-500">
            Only active, activated users who hold the selected account role can be assigned. Course Authors cannot be assigned as Instructors or Assessors.
          </p>

          <div>
            <label className="block text-xs font-semibold text-zinc-900">Allocation Role</label>
            <select
              value={roleCode}
              onChange={(e) => {
                setRoleCode(e.target.value as 'INSTRUCTOR' | 'ASSESSOR');
                setStaffUserId('');
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="INSTRUCTOR">Instructor (Monitors Learners & Progress)</option>
              <option value="ASSESSOR">Assessor (Grades Assignments & Rubrics)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-900">
              Eligible {roleCode === 'INSTRUCTOR' ? 'Instructors' : 'Assessors'}
            </label>
            {staffLoading ? (
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Loading eligible staff...
              </div>
            ) : eligibleStaff.length === 0 ? (
              <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                No active {roleCode === 'INSTRUCTOR' ? 'instructors' : 'assessors'} are available. Invite and activate{' '}
                {roleCode === 'INSTRUCTOR' ? 'an instructor' : 'an assessor'} before assigning one to this course.
              </div>
            ) : (
              <select
                value={staffUserId}
                onChange={(e) => setStaffUserId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              >
                <option value="">
                  Select active {roleCode === 'INSTRUCTOR' ? 'instructor' : 'assessor'}...
                </option>
                {eligibleStaff.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
            )}
          </div>

          <LoadingButton
            type="button"
            className="w-full"
            disabled={!activeCourseId || !staffUserId || eligibleStaff.length === 0}
            loading={assignMutation.isPending}
            loadingText={roleCode === 'INSTRUCTOR' ? 'Assigning Instructor...' : 'Assigning Assessor...'}
            onClick={() => assignMutation.mutate()}
          >
            Assign {roleCode === 'INSTRUCTOR' ? 'Instructor' : 'Assessor'}
          </LoadingButton>
        </div>

        {/* Right: Separate Staff Sections */}
        <div className="lg:col-span-7 space-y-5">
          {/* Course Author Ownership Card */}
          {course && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-zinc-900">Course Author (Content Owner)</h3>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  Ownership
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-xs font-bold text-white">
                    {getInitials(course.author.fullName)}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">{course.author.fullName}</p>
                    <p className="text-xs text-slate-500">{course.author.email} · Account Role: COURSE_AUTHOR</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerUserId(course.author.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:border-[#0D9488]"
                >
                  <Eye className="h-3.5 w-3.5" /> View Details
                </button>
              </div>
            </div>
          )}

          {/* Assigned Instructors */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-zinc-900">Assigned Instructors ({instructors.length})</h3>
              <button
                type="button"
                onClick={() => {
                  setRoleCode('INSTRUCTOR');
                  setStaffUserId('');
                }}
                className="text-xs font-semibold text-[#0D9488] hover:underline"
              >
                + Assign Instructor
              </button>
            </div>
            {instructors.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                No instructors assigned to this course yet.
              </p>
            ) : (
              <div className="space-y-3">
                {instructors.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-[#0D9488] border border-teal-200">
                        {getInitials(a.user.fullName)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-zinc-900">{a.user.fullName}</p>
                          <StatusBadge status={a.user.isActive ? 'ACTIVE' : 'ARCHIVED'} />
                        </div>
                        <p className="text-xs text-slate-500">
                          {a.user.email} · Role: INSTRUCTOR · Assigned {new Date(a.assignedAt).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDrawerUserId(a.user.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:border-[#0D9488]"
                      >
                        <Eye className="h-3.5 w-3.5" /> Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setRemoveTarget(a)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assigned Assessors */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-zinc-900">Assigned Assessors ({assessors.length})</h3>
              <button
                type="button"
                onClick={() => {
                  setRoleCode('ASSESSOR');
                  setStaffUserId('');
                }}
                className="text-xs font-semibold text-[#0D9488] hover:underline"
              >
                + Assign Assessor
              </button>
            </div>
            {course && course.assignments.length > 0 && assessors.length === 0 && (
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  This course has {course.assignments.length} assignment(s) but no assigned assessor. Assign an active assessor so learner submissions can be evaluated.
                </span>
              </div>
            )}
            {assessors.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                No assessors assigned to this course yet.
              </p>
            ) : (
              <div className="space-y-3">
                {assessors.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-[#0D9488] border border-teal-200">
                        {getInitials(a.user.fullName)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-zinc-900">{a.user.fullName}</p>
                          <StatusBadge status={a.user.isActive ? 'ACTIVE' : 'ARCHIVED'} />
                        </div>
                        <p className="text-xs text-slate-500">
                          {a.user.email} · Role: ASSESSOR · Assigned {new Date(a.assignedAt).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDrawerUserId(a.user.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:border-[#0D9488]"
                      >
                        <Eye className="h-3.5 w-3.5" /> Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setRemoveTarget(a)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Dialog for Staff Removal */}
      <ConfirmDialog
        open={!!removeTarget}
        title="Remove Course Staff Assignment"
        description={
          removeTarget
            ? `Remove ${removeTarget.user.fullName} (${removeTarget.roleCode}) from "${course?.title}"? Their account will remain active, but their access to this course will be revoked immediately.`
            : ''
        }
        confirmLabel={removeMutation.isPending ? 'Removing Assignment...' : 'Remove Assignment'}
        variant="danger"
        loading={removeMutation.isPending}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) removeMutation.mutate(removeTarget.id);
        }}
      />

      {/* Staff Details Drawer */}
      {drawerUserId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-zinc-900/40 backdrop-blur-xs">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-base font-bold text-zinc-900">Staff Member Details</h3>
              <button
                type="button"
                onClick={() => setDrawerUserId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {drawerLoading || !staffDrawerData ? (
              <div className="mt-6">
                <SkeletonCard />
              </div>
            ) : (
              <div className="mt-5 space-y-5 text-sm">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-sm font-bold text-[#0D9488]">
                    {getInitials(staffDrawerData.staff.fullName)}
                  </div>
                  <div>
                    <p className="font-bold text-zinc-900">{staffDrawerData.staff.fullName}</p>
                    <p className="text-xs text-slate-500">{staffDrawerData.staff.email}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <StatusBadge status={staffDrawerData.staff.isActive ? 'ACTIVE' : 'ARCHIVED'} />
                      <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                        <UserCheck className="h-3.5 w-3.5 text-[#0D9488]" />
                        {staffDrawerData.staff.isEmailVerified ? 'Activated' : 'Pending Activation'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
                  <div>
                    <p className="text-slate-500">Account Role</p>
                    <p className="font-bold text-zinc-900">
                      {staffDrawerData.staff.roles.map((r) => r.role.name).join(', ')}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Joined</p>
                    <p className="font-bold text-zinc-900">
                      {new Date(staffDrawerData.staff.createdAt).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Assigned Courses</p>
                    <p className="font-bold text-zinc-900">{staffDrawerData.workload.assignedCoursesCount}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Authored Courses</p>
                    <p className="font-bold text-zinc-900">{staffDrawerData.workload.authoredCoursesCount}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Enrolled Learners (Instructor)</p>
                    <p className="font-bold text-zinc-900">{staffDrawerData.workload.enrolledLearnersCount}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Graded / Pending (Assessor)</p>
                    <p className="font-bold text-zinc-900">
                      {staffDrawerData.workload.gradedSubmissionsCount} / {staffDrawerData.workload.pendingSubmissionsCount}
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                    Current Course Assignments
                  </h4>
                  {staffDrawerData.staff.courseStaffAssignments.length === 0 ? (
                    <p className="text-xs text-slate-500">No active course assignments.</p>
                  ) : (
                    <div className="space-y-2">
                      {staffDrawerData.staff.courseStaffAssignments.map((ca) => (
                        <div key={ca.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                          <p className="font-semibold text-zinc-900">{ca.course.title}</p>
                          <p className="text-slate-500">
                            {ca.roleCode} · {ca.course._count.enrollments} learner(s) · {ca.course.status}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {staffDrawerData.staff.authoredCourses.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                      Authored Courses
                    </h4>
                    <div className="space-y-2">
                      {staffDrawerData.staff.authoredCourses.map((ac) => (
                        <div key={ac.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                          <span className="font-semibold text-zinc-900">{ac.title}</span>
                          <StatusBadge status={ac.status} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </PortalShell>
  );
}

export default function AdminStaffAllocationPage() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <AdminStaffAllocationInner />
    </Suspense>
  );
}
