'use client';

import React from 'react';
import { PortalShell } from '@/components/ui/PortalShell';
import { assessorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { ProfileSettingsPanel } from '@/components/ProfileSettingsPanel';

export default function AssessorProfilePage() {
  return (
    <PortalShell
      portalTitle="Assessor Portal"
      sections={assessorSections}
      breadcrumbs={[{ label: 'Assessor', href: '/assessor' }, { label: 'Profile' }]}
    >
      <PageHeader title="Assessor Profile" description="Manage your profile and password." />
      <ProfileSettingsPanel />
    </PortalShell>
  );
}
