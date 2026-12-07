'use client';

import React from 'react';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { ProfileSettingsPanel } from '@/components/ProfileSettingsPanel';

export default function AuthorProfilePage() {
  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'Profile' }]}
    >
      <PageHeader title="Author Profile" description="Manage your author profile and security credentials." />
      <ProfileSettingsPanel />
    </PortalShell>
  );
}
