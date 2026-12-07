import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { env } from './env';
import { logger } from './logger';

export function buildDatasourceUrl(rawUrl = env.DATABASE_URL): string | undefined {
  if (!rawUrl) return undefined;
  try {
    const parsed = new URL(rawUrl);

    if (!parsed.searchParams.has('connection_limit')) {
      parsed.searchParams.set('connection_limit', '10');
    }

    const rawCertPath = env.DATABASE_CA_CERT_PATH?.trim().replace(/^["']|["']$/g, '');
    if (rawCertPath) {
      const resolved = path.resolve(process.cwd(), rawCertPath);
      if (fs.existsSync(resolved)) {
        parsed.searchParams.set('sslmode', 'verify-full');
        parsed.searchParams.set('sslrootcert', resolved.replace(/\\/g, '/'));
      } else {
        logger.warn({ certPath: rawCertPath }, 'DATABASE_CA_CERT_PATH not found on disk');
      }
    }

    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

const datasourceUrl = buildDatasourceUrl();

export const prisma = new PrismaClient({
  ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
  transactionOptions: {
    maxWait: 15000,
    timeout: 20000,
  },
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
