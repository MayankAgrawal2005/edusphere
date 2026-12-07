import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { env } from './env';
import { logger } from './logger';

function buildDatasourceUrl(): string | undefined {
  if (!env.DATABASE_URL) return undefined;
  let url = env.DATABASE_URL;

  // Enforce conservative connection limit for Supabase pooler if not explicitly set
  if (!url.includes('connection_limit=')) {
    const sep = url.includes('?') ? '&' : '?';
    url = `${url}${sep}connection_limit=5`;
  }

  // Attach Supabase CA certificate path if provided
  if (env.DATABASE_CA_CERT_PATH && !url.includes('sslrootcert=')) {
    const resolved = path.resolve(process.cwd(), env.DATABASE_CA_CERT_PATH);
    if (fs.existsSync(resolved)) {
      const sep = url.includes('?') ? '&' : '?';
      url = `${url}${sep}sslmode=verify-full&sslrootcert=${encodeURIComponent(resolved)}`;
    } else {
      logger.warn({ certPath: env.DATABASE_CA_CERT_PATH }, 'DATABASE_CA_CERT_PATH not found on disk');
    }
  }

  return url;
}

const datasourceUrl = buildDatasourceUrl();

export const prisma = new PrismaClient({
  ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
