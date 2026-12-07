'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiClientError, apiFetch } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { PortalShell } from '@/components/ui/PortalShell';
import { adminSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';
import { SkeletonTable } from '@/components/ui/Skeleton';

export default function AdminCategoriesPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.categories.all,
    queryFn: () =>
      apiFetch<{ categories: Array<{ id: string; name: string; slug: string; description?: string | null; _count: { courses: number } }> }>(
        '/categories'
      ),
  });

  const createCat = useMutation({
    mutationFn: () =>
      apiFetch<{ category?: { id: string; name: string; slug: string; description?: string | null }; message: string }>('/categories', {
        method: 'POST',
        body: JSON.stringify({
          name,
          slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          description,
        }),
      }),
    onSuccess: (res) => {
      if (res.category) {
        queryClient.setQueryData<{
          categories: Array<{ id: string; name: string; slug: string; description?: string | null; _count: { courses: number } }>;
        }>(queryKeys.categories.all, (prev) =>
          prev
            ? {
                categories: [
                  ...prev.categories,
                  { ...res.category!, _count: { courses: 0 } },
                ],
              }
            : prev
        );
      }
      toast.success(res.message);
      setName('');
      setSlug('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Unable to create category.'),
  });

  return (
    <PortalShell
      portalTitle="Administrator"
      sections={adminSections}
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Categories' }]}
    >
      <PageHeader title="Categories" description="Organize the EduSphere course catalog into structured disciplines." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 h-fit">
          <h2 className="text-base font-bold text-zinc-900">Add Category</h2>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Category Name"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="category-slug (optional)"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
          <LoadingButton
            type="button"
            loading={createCat.isPending}
            loadingText="Creating..."
            onClick={() => createCat.mutate()}
          >
            Create Category
          </LoadingButton>
        </div>

        <div className="lg:col-span-2">
          {isLoading ? (
            <SkeletonTable rows={4} cols={3} />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Category</th>
                    <th className="px-5 py-3.5">Slug</th>
                    <th className="px-5 py-3.5">Published Courses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.categories ?? []).map((c) => (
                    <tr key={c.id}>
                      <td className="px-5 py-3.5 font-semibold text-zinc-900">{c.name}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500">{c.slug}</td>
                      <td className="px-5 py-3.5 font-medium">{c._count?.courses ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PortalShell>
  );
}
