import { createClient, SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import path from 'path';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { Errors } from '../utils/errors';

let cachedClient: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw Errors.storageUnavailable();
  }
  if (!cachedClient) {
    cachedClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedClient;
}

export async function uploadToSupabaseStorage(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  folder: string;
  isPublic: boolean;
}): Promise<{ bucket: string; storagePath: string; publicUrl?: string }> {
  const client = getClient();
  const bucket = params.isPublic ? env.SUPABASE_PUBLIC_BUCKET : env.SUPABASE_PRIVATE_BUCKET;
  const ext = path.extname(params.originalName).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const storagePath = `${params.folder}/${crypto.randomUUID()}${ext}`;

  const { error } = await client.storage.from(bucket).upload(storagePath, params.buffer, {
    contentType: params.mimeType,
    upsert: false,
  });

  if (error) {
    logger.error({ bucket, storagePath, error: error.message }, 'Supabase Storage upload failed');
    throw Errors.storageUnavailable();
  }

  let publicUrl: string | undefined;
  if (params.isPublic) {
    const { data } = client.storage.from(bucket).getPublicUrl(storagePath);
    publicUrl = data.publicUrl;
  }

  return { bucket, storagePath, publicUrl };
}

export async function createSignedDownloadUrl(bucket: string, storagePath: string, expiresInSec = 300): Promise<string> {
  const client = getClient();
  const { data, error } = await client.storage.from(bucket).createSignedUrl(storagePath, expiresInSec);
  if (error || !data?.signedUrl) {
    logger.error({ bucket, storagePath, error: error?.message }, 'Failed to create signed URL');
    throw Errors.storageUnavailable();
  }
  return data.signedUrl;
}

export async function deleteFromSupabaseStorage(bucket: string, storagePath: string): Promise<void> {
  try {
    const client = getClient();
    await client.storage.from(bucket).remove([storagePath]);
  } catch (err) {
    logger.warn({ bucket, storagePath, err }, 'Orphan storage cleanup failed');
  }
}
