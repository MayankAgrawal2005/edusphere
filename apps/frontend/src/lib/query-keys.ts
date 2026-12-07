/**
 * Centralized TanStack Query key factory for EduSphere.
 * Ensures consistent cache lookup, optimistic updates, and targeted invalidation.
 */
export const queryKeys = {
  categories: {
    all: ['public-categories'] as const,
  },
  courses: {
    all: ['courses'] as const,
    publicFeatured: ['public-featured-courses'] as const,
    catalog: (filters?: Record<string, string>) => ['courses', 'catalog', filters ?? {}] as const,
    detail: (idOrSlug: string) => ['course-detail', idOrSlug] as const,
    curriculum: (courseId: string) => ['course-curriculum', courseId] as const,
    assessments: (courseId: string) => ['course-assessments-builder', courseId] as const,
    assignments: (courseId: string) => ['course-assignments-builder', courseId] as const,
  },
  admin: {
    overview: ['admin-overview'] as const,
    staff: ['admin-staff'] as const,
    staffAlloc: ['admin-staff-alloc'] as const,
    staffDetail: (userId: string) => ['admin-staff-detail-drawer', userId] as const,
    learners: (search?: string) => ['admin-learners', search ?? ''] as const,
    learnerDetail: (userId: string) => ['admin-learner-detail', userId] as const,
    courses: ['admin-all-courses-alloc'] as const,
    reviewQueue: ['admin-review-queue'] as const,
    reviewDetail: (courseId: string) => ['admin-course-review', courseId] as const,
    allocDetail: (courseId: string) => ['admin-course-alloc-detail', courseId] as const,
    enrollments: ['admin-enrollments'] as const,
    assessments: ['admin-assessments'] as const,
    assignments: ['admin-assignments'] as const,
    certificates: ['admin-certificates'] as const,
    payments: ['admin-payments'] as const,
    auditLogs: ['admin-audit-logs'] as const,
    failedJobs: ['admin-failed-jobs'] as const,
    integrations: ['admin-integrations'] as const,
  },
  author: {
    courses: ['author-courses-builder'] as const,
    questionBank: ['author-question-bank'] as const,
  },
  learner: {
    enrollments: ['my-enrollments'] as const,
    attempts: ['my-attempts'] as const,
    attemptDetail: (attemptId: string) => ['assessment-attempt', attemptId] as const,
    assignments: ['learner-assignments'] as const,
    certificates: ['my-certificates'] as const,
    payments: ['my-payments'] as const,
    calendar: ['my-calendar'] as const,
  },
  instructor: {
    courses: ['instructor-courses'] as const,
    students: (search?: string, courseId?: string) =>
      ['instructor-students', search ?? '', courseId ?? ''] as const,
    studentDetail: (userId: string, courseId: string) =>
      ['instructor-student-detail', userId, courseId] as const,
    analytics: ['instructor-analytics'] as const,
  },
  assessor: {
    queue: ['assessor-queue'] as const,
    reEvaluations: ['re-evaluations'] as const,
  },
  notifications: {
    all: ['notifications'] as const,
  },
} as const;
