'use client';

import React from 'react';
import { PortalShell } from '@/components/ui/PortalShell';
import { instructorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { ProfileSettingsPanel } from '@/components/ProfileSettingsPanel';

export default function InstructorProfilePage() {
  return (
    <PortalShell
      portalTitle="Instructor Portal"
      sections={instructorSections}
      breadcrumbs={[{ label: 'Instructor', href: '/instructor' }, { label: 'Profile' }]}
    >
      <PageHeader title="Instructor Profile" description="Manage your profile and password." />
      <ProfileSettingsPanel />
    </PortalShell>
  );
}
