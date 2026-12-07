'use client';

import React, { useRef, useState } from 'react';
import { FileCheck2, Loader2, UploadCloud, X } from 'lucide-react';
import { ApiClientError, apiFetch } from '@/lib/api';

export interface UploadedAssetInfo {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  publicUrl?: string | null;
}

export function FileUploader({
  purpose = 'assignment',
  accept = '.pdf,.txt,.md,.zip,.png,.jpg,.jpeg,.webp',
  maxSizeMb = 10,
  onUploaded,
}: {
  purpose?: 'thumbnail' | 'assignment' | 'resource';
  accept?: string;
  maxSizeMb?: number;
  onUploaded: (asset: UploadedAssetInfo) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<UploadedAssetInfo | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    const maxBytes = maxSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(`Your selected file is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The maximum allowed size is ${maxSizeMb} MB.`);
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('purpose', purpose);

    setUploading(true);
    try {
      const res = await apiFetch<{
        asset: { id: string; originalName: string; mimeType: string; sizeBytes: number };
        publicUrl?: string | null;
      }>('/uploads', {
        method: 'POST',
        body: formData,
      });
      const info: UploadedAssetInfo = { ...res.asset, publicUrl: res.publicUrl };
      setUploaded(info);
      onUploaded(info);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Your file could not be uploaded. Check your connection and try again.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
          dragging
            ? 'border-[#0D9488] bg-[#F0FDFA]'
            : 'border-slate-300 bg-slate-50/70 hover:border-teal-400 hover:bg-[#F0FDFA]/50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />
        {uploading ? (
          <div className="flex flex-col items-center gap-2 text-sm text-[#0D9488]">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="font-medium">Uploading to secure cloud storage...</span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            <UploadCloud className="h-7 w-7 text-[#0D9488]" />
            <p className="text-sm font-medium text-zinc-900">
              Drag and drop a file here, or <span className="text-[#0D9488] underline">browse</span>
            </p>
            <p className="text-xs text-slate-500">Accepted: {accept} (max {maxSizeMb} MB)</p>
          </div>
        )}
      </div>

      {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}

      {uploaded && (
        <div className="mt-2.5 flex items-center justify-between rounded-xl border border-teal-200 bg-[#F0FDFA] px-3.5 py-2 text-xs">
          <span className="flex items-center gap-2 font-medium text-teal-900 truncate">
            <FileCheck2 className="h-4 w-4 shrink-0 text-[#0D9488]" />
            {uploaded.originalName} ({Math.max(1, Math.round(uploaded.sizeBytes / 1024))} KB)
          </span>
          <button
            type="button"
            onClick={() => setUploaded(null)}
            className="text-slate-500 hover:text-zinc-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
