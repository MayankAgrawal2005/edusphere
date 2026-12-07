/**
 * Safe Password Rotation Script for Pre-Deployment Hardening.
 * Replaces weak seeded passwords (e.g. 12345678) on demo/privileged accounts.
 * Reads NEW_ADMIN_PASSWORD and NEW_STAFF_PASSWORD from environment variables
 * (never prints or logs plaintext passwords).
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(process.cwd(), 'apps/backend/.env') });

import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const adminPw = process.env.NEW_ADMIN_PASSWORD?.trim();
  const staffPw = process.env.NEW_STAFF_PASSWORD?.trim();

  if (!adminPw || adminPw.length < 12) {
    throw new Error('Set NEW_ADMIN_PASSWORD (min 12 chars) in your local shell before running.');
  }
  if (!staffPw || staffPw.length < 12) {
    throw new Error('Set NEW_STAFF_PASSWORD (min 12 chars) in your local shell before running.');
  }

  const [adminHash, staffHash] = await Promise.all([
    bcrypt.hash(adminPw, 12),
    bcrypt.hash(staffPw, 12),
  ]);

  const adminRes = await prisma.user.updateMany({
    where: { email: 'admin@edusphere.test' },
    data: { passwordHash: adminHash },
  });

  const staffRes = await prisma.user.updateMany({
    where: {
      email: {
        in: ['neha@edusphere.test', 'rahul@edusphere.test', 'amit@edusphere.test'],
      },
    },
    data: { passwordHash: staffHash },
  });

  // Revoke all existing refresh sessions so old tokens cannot persist
  await prisma.refreshSession.updateMany({
    where: { revokedAt: null },
    data: { revokedAt: new Date() },
  });

  console.log(
    JSON.stringify({
      rotatedAdminAccounts: adminRes.count,
      rotatedStaffAccounts: staffRes.count,
      refreshSessionsRevoked: true,
    })
  );
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : 'Rotation failed');
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
