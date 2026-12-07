'use client';

import React from 'react';
import { PortalShell } from '@/components/ui/PortalShell';
import { learnerSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { ProfileSettingsPanel } from '@/components/ProfileSettingsPanel';

export default function LearnerProfilePage() {
  return (
    <PortalShell
      portalTitle="Learner Portal"
      sections={learnerSections}
      breadcrumbs={[{ label: 'Learner', href: '/learner' }, { label: 'Profile' }]}
    >
      <PageHeader title="Profile & Security" description="Manage your learner profile and update your password." />
      <ProfileSettingsPanel />
    </PortalShell>
  );
}
