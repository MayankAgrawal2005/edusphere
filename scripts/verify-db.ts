import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../apps/backend/.env') });

function sanitizeDbUrl(rawUrl?: string): Record<string, string> {
  if (!rawUrl) {
    return { configured: 'false' };
  }
  try {
    const parsed = new URL(rawUrl);
    return {
      configured: 'true',
      protocol: parsed.protocol.replace(':', ''),
      host: parsed.hostname,
      port: parsed.port || '5432',
      database: parsed.pathname.replace('/', '') || 'postgres',
      sslmode: parsed.searchParams.get('sslmode') || 'default',
      pgbouncer: parsed.searchParams.get('pgbouncer') || 'false',
    };
  } catch {
    return { configured: 'invalid-url-format' };
  }
}

async function main() {
  console.log('=== EduSphere Database Connectivity Verification ===');
  console.log('DATABASE_URL:', sanitizeDbUrl(process.env.DATABASE_URL));
  console.log('DIRECT_URL:', sanitizeDbUrl(process.env.DIRECT_URL));

  if (!process.env.DATABASE_URL) {
    console.error('ERROR: DATABASE_URL is not configured. Set it in apps/backend/.env before running verification.');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const startedAt = Date.now();
    const versionRows = await prisma.$queryRaw<Array<{ version: string }>>`SELECT version()`;
    const latencyMs = Date.now() - startedAt;

    const [roleCount, userCount, courseCount] = await Promise.all([
      prisma.role.count(),
      prisma.user.count(),
      prisma.course.count(),
    ]);

    console.log('Connection Status: CONNECTED');
    console.log(`Query Latency: ${latencyMs}ms`);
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
