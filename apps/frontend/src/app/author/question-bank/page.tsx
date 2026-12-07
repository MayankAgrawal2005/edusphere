'use client';

import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, FileSpreadsheet } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';
import { PortalShell } from '@/components/ui/PortalShell';
import { authorSections } from '@/components/nav-config';
import { PageHeader } from '@/components/ui/PageHeader';
import { LoadingButton } from '@/components/ui/LoadingButton';

const CSV_TEMPLATE = `prompt,option_a,option_b,option_c,option_d,correct_options,marks,explanation
What keyword defines a Python function?,func,def,function,define,B,5,Python uses def.
Which SQL clause filters groups?,WHERE,HAVING,ORDER BY,LIMIT,B,5,HAVING filters aggregated groups.`;

export default function AuthorQuestionBankPage() {
  const [csvContent, setCsvContent] = useState(CSV_TEMPLATE);
  const [preview, setPreview] = useState<{
    valid: boolean;
    valid_rows?: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);

  const validateCsv = useMutation({
    mutationFn: () =>
      apiFetch<{ valid: boolean; valid_rows?: number; errors: Array<{ row: number; message: string }> }>(
        '/assessments/csv/validate',
        { method: 'POST', body: JSON.stringify({ csvContent }) }
      ),
    onSuccess: (res) => {
      setPreview(res);
      if (res.valid) toast.success(`Validated ${res.valid_rows ?? 0} question(s) successfully.`);
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Validation failed.'),
  });

  const downloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'edusphere-question-bank-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PortalShell
      portalTitle="Author Studio"
      sections={authorSections}
      breadcrumbs={[{ label: 'Course Author', href: '/author' }, { label: 'Question Bank' }]}
    >
      <PageHeader
        title="Question Bank CSV Validator"
        description="Validate MCQ CSV imports through the Python content service before adding to an assessment."
        actions={
          <button
            type="button"
            onClick={downloadTemplate}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900"
          >
            <Download className="h-4 w-4 text-[#0D9488]" />
            Download CSV Template
          </button>
        }
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-900">
          <FileSpreadsheet className="h-4 w-4 text-[#0D9488]" />
          CSV Content
        </div>
        <textarea
          rows={8}
          value={csvContent}
          onChange={(e) => setCsvContent(e.target.value)}
          className="w-full rounded-xl border border-slate-300 p-3.5 font-mono text-xs"
        />
        <LoadingButton
          type="button"
          loading={validateCsv.isPending}
          loadingText="Validating CSV..."
          onClick={() => validateCsv.mutate()}
        >
          Validate Question Bank CSV
        </LoadingButton>

        {preview && (
          <div className={`rounded-xl border p-4 text-xs ${preview.valid ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'}`}>
            <p className="font-bold">
              {preview.valid ? `Valid (${preview.valid_rows ?? 0} questions ready)` : 'Validation Errors Detected'}
            </p>
            {preview.errors.map((e, i) => (
              <p key={i} className="mt-1 text-rose-700">Row {e.row}: {e.message}</p>
            ))}
          </div>
        )}
      </div>
    </PortalShell>
  );
}
