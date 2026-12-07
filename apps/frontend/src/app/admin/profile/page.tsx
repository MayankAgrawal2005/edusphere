'use client';

import React from 'react';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { ProfileSettingsPanel } from '@/components/ProfileSettingsPanel';

export default function AdminProfilePage() {
  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Profile' }]}
    >
      <PageHeader title="Account Profile" description="Manage your administrator profile and security credentials." />
      <ProfileSettingsPanel />
    </PortalShell>
  );
}
