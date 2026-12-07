import React from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  BookCheck,
  BookOpen,
  BookPlus,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  History,
  Layers,
  LayoutDashboard,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { NavSection } from './ui/PortalShell';

export const adminSections: NavSection[] = [
  {
    title: 'Administration',
    items: [
      { label: 'Overview', href: '/admin', icon: <LayoutDashboard className="h-4 w-4" /> },
      { label: 'Learners', href: '/admin/learners', icon: <Users className="h-4 w-4" /> },
      { label: 'Staff Management', href: '/admin/staff', icon: <UserCheck className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Course Management',
    items: [
      { label: 'All Courses', href: '/admin/courses', icon: <BookOpen className="h-4 w-4" /> },
      { label: 'Course Review', href: '/admin/courses/review', icon: <BookCheck className="h-4 w-4" /> },
      { label: 'Staff Allocation', href: '/admin/courses/allocation', icon: <ShieldCheck className="h-4 w-4" /> },
      { label: 'Categories', href: '/admin/categories', icon: <Layers className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Academic Operations',
    items: [
      { label: 'Enrollments', href: '/admin/enrollments', icon: <GraduationCap className="h-4 w-4" /> },
      { label: 'Assessment Reports', href: '/admin/assessments', icon: <ClipboardCheck className="h-4 w-4" /> },
      { label: 'Assignment Reports', href: '/admin/assignments', icon: <FileText className="h-4 w-4" /> },
      { label: 'Certificates', href: '/admin/certificates', icon: <Award className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Finance & Monitoring',
    items: [
      { label: 'Payments', href: '/admin/payments', icon: <CreditCard className="h-4 w-4" /> },
      { label: 'Learning Analytics', href: '/admin/analytics', icon: <BarChart3 className="h-4 w-4" /> },
      { label: 'Integration Activity', href: '/admin/integrations', icon: <Activity className="h-4 w-4" /> },
      { label: 'Failed Jobs', href: '/admin/failed-jobs', icon: <RefreshCw className="h-4 w-4" /> },
      { label: 'Audit Logs', href: '/admin/audit-logs', icon: <ScrollText className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Account',
    items: [{ label: 'Profile', href: '/admin/profile', icon: <Settings className="h-4 w-4" /> }],
  },
];

export const authorSections: NavSection[] = [
  {
    title: 'Author Studio',
    items: [
      { label: 'Overview', href: '/author', icon: <LayoutDashboard className="h-4 w-4" /> },
      { label: 'My Courses', href: '/author/courses', icon: <BookOpen className="h-4 w-4" /> },
      { label: 'Create Course', href: '/author/courses/create', icon: <BookPlus className="h-4 w-4" /> },
      { label: 'Course Builder', href: '/author/builder', icon: <Wrench className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Content',
    items: [
      { label: 'Learning Resources', href: '/author/resources', icon: <FolderOpen className="h-4 w-4" /> },
      { label: 'Question Bank', href: '/author/question-bank', icon: <FileSpreadsheet className="h-4 w-4" /> },
      { label: 'Assessments', href: '/author/assessments', icon: <ClipboardCheck className="h-4 w-4" /> },
      { label: 'Assignments', href: '/author/assignments', icon: <FileText className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Governance & Account',
    items: [
      { label: 'Review Status', href: '/author/reviews', icon: <BookCheck className="h-4 w-4" /> },
      { label: 'Change History', href: '/author/history', icon: <History className="h-4 w-4" /> },
      { label: 'Profile', href: '/author/profile', icon: <Settings className="h-4 w-4" /> },
    ],
  },
];

export const learnerSections: NavSection[] = [
  {
    title: 'Learning',
    items: [
      { label: 'Overview', href: '/learner', icon: <LayoutDashboard className="h-4 w-4" /> },
      { label: 'Explore Courses', href: '/courses', icon: <Compass className="h-4 w-4" /> },
      { label: 'My Learning', href: '/learner/courses', icon: <BookOpen className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Academic',
    items: [
      { label: 'Assessments', href: '/learner/attempts', icon: <GraduationCap className="h-4 w-4" /> },
      { label: 'Assignments', href: '/learner/assignments', icon: <FileText className="h-4 w-4" /> },
      { label: 'Grades & Feedback', href: '/learner/grades', icon: <CheckCircle2 className="h-4 w-4" /> },
      { label: 'Certificates', href: '/learner/certificates', icon: <Award className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Personal',
    items: [
      { label: 'Calendar', href: '/learner/calendar', icon: <Calendar className="h-4 w-4" /> },
      { label: 'Payment History', href: '/learner/payments', icon: <CreditCard className="h-4 w-4" /> },
      { label: 'Profile', href: '/learner/profile', icon: <Settings className="h-4 w-4" /> },
    ],
  },
];

export const instructorSections: NavSection[] = [
  {
    title: 'Teaching',
    items: [
      { label: 'Overview', href: '/instructor', icon: <LayoutDashboard className="h-4 w-4" /> },
      { label: 'Assigned Courses', href: '/instructor/courses', icon: <BookOpen className="h-4 w-4" /> },
      { label: 'Students', href: '/instructor/students', icon: <Users className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Academic Monitoring',
    items: [
      { label: 'At-Risk Learners', href: '/instructor/at-risk', icon: <AlertTriangle className="h-4 w-4" /> },
      { label: 'Course Analytics', href: '/instructor/analytics', icon: <BarChart3 className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Calendar', href: '/instructor/calendar', icon: <Calendar className="h-4 w-4" /> },
      { label: 'Profile', href: '/instructor/profile', icon: <Settings className="h-4 w-4" /> },
    ],
  },
];

export const assessorSections: NavSection[] = [
  {
    title: 'Evaluation',
    items: [
      { label: 'Overview', href: '/assessor', icon: <LayoutDashboard className="h-4 w-4" /> },
      { label: 'Pending Submissions', href: '/assessor/pending', icon: <FileCheck2 className="h-4 w-4" /> },
      { label: 'Graded Submissions', href: '/assessor/graded', icon: <CheckCircle2 className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Academic Review',
    items: [
      { label: 'Re-evaluation Requests', href: '/assessor/re-evaluations', icon: <RefreshCw className="h-4 w-4" /> },
      { label: 'Profile', href: '/assessor/profile', icon: <Settings className="h-4 w-4" /> },
    ],
  },
];
