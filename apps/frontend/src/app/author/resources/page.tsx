'use client';

import React, { useState } from 'react';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { FileUploader, UploadedAssetInfo } from '@/components/ui/FileUploader';

export default function AuthorResourcesPage() {
  const [uploadedList, setUploadedList] = useState<UploadedAssetInfo[]>([]);

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'Learning Resources' }]}
    >
      <PageHeader title="Learning Resources" description="Upload PDF guides, datasets, and study material to Supabase Storage." />
      <div className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <FileUploader
          purpose="resource"
          onUploaded={(asset) => setUploadedList((prev) => [asset, ...prev])}
        />
        {uploadedList.length > 0 && (
          <div className="space-y-2 pt-2">
            <p className="text-xs font-bold text-zinc-900">Recently Uploaded Assets</p>
            {uploadedList.map((a) => (
              <div key={a.id} className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs">
                <span className="font-medium">{a.originalName}</span>
                <span className="font-mono text-slate-500">{a.id}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </PortalShell>
  );
}
