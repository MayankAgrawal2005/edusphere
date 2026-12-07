import React from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CreditCard,
  FileText,
  GraduationCap,
  Settings,
} from 'lucide-react';
import { NavItem } from '@/components/PortalLayout';

export const learnerNav: NavItem[] = [
  { label: 'My Learning', href: '/learner', icon: <BookOpen className="h-4 w-4" /> },
  { label: 'Assessments', href: '/learner/attempts', icon: <GraduationCap className="h-4 w-4" /> },
  { label: 'Assignments', href: '/learner/assignments', icon: <FileText className="h-4 w-4" /> },
  { label: 'Certificates', href: '/learner/certificates', icon: <Award className="h-4 w-4" /> },
  { label: 'Calendar', href: '/learner/calendar', icon: <Calendar className="h-4 w-4" /> },
  { label: 'Payments', href: '/learner/payments', icon: <CreditCard className="h-4 w-4" /> },
  { label: 'Profile', href: '/learner/profile', icon: <Settings className="h-4 w-4" /> },
];
