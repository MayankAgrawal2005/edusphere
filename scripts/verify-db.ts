import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

dotenv.config({ path: path.resolve(__dirname, '../apps/backend/.env') });

import { prisma, buildDatasourceUrl } from '../apps/backend/src/config/prisma';

function sanitizeDbUrl(rawUrl?: string): Record<string, string> {
  if (!rawUrl) return { configured: 'false' };
  try {
    const parsed = new URL(rawUrl);
    return {
      configured: 'true',
      protocol: parsed.protocol.replace(':', ''),
      host: parsed.hostname,
      port: parsed.port || '5432',
      database: parsed.pathname.replace('/', '') || 'postgres',
      sslmode: parsed.searchParams.get('sslmode') || 'default',
      sslrootcertConfigured: parsed.searchParams.has('sslrootcert') ? 'true' : 'false',
      connectionLimit: parsed.searchParams.get('connection_limit') || 'default',
    };
  } catch {
    return { configured: 'invalid-url-format' };
  }
}

async function main() {
  console.log('=== EduSphere Database Connectivity & TLS Verification ===');
  const runtimeUrl = buildDatasourceUrl();
  console.log('RUNTIME_DATABASE_URL:', sanitizeDbUrl(runtimeUrl));
  console.log('DIRECT_URL:', sanitizeDbUrl(process.env.DIRECT_URL));

  const certPath = process.env.DATABASE_CA_CERT_PATH?.trim().replace(/^["']|["']$/g, '');
  console.log('CA Certificate Exists:', certPath ? fs.existsSync(certPath) : false);

  try {
    const startedAt = Date.now();
    const versionRows = await prisma.$queryRaw<Array<{ version: string }>>`SELECT version()`;
    const sslRows = await prisma.$queryRaw<Array<{ ssl: boolean; version: string | null }>>`
      SELECT ssl, version FROM pg_stat_ssl WHERE pid = pg_backend_pid()
    `;
    const latencyMs = Date.now() - startedAt;

    const [roleCount, userCount, courseCount] = await Promise.all([
      prisma.role.count(),
      prisma.user.count(),
      prisma.course.count(),
    ]);

    console.log('Connection Status: CONNECTED');
    console.log(`Query Latency: ${latencyMs}ms`);
    console.log(`TLS Active: ${sslRows[0]?.ssl ?? 'unknown'} (${sslRows[0]?.version ?? 'n/a'})`);
    console.log(`PostgreSQL Version: ${versionRows[0]?.version?.split(',')[0] ?? 'unknown'}`);
    console.log(`Table Counts -> Roles: ${roleCount}, Users: ${userCount}, Courses: ${courseCount}`);
  } catch (err) {
    console.error('Connection Status: FAILED');
    console.error('Reason:', err instanceof Error ? err.message : 'Unknown database error');
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
