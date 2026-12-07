import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Response } from 'express';
import { RoleName } from '@edusphere/shared';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { AppError, Errors } from '../../utils/errors';
import { enqueueOutboxEvent } from '../../services/outbox.service';
import { recordAuditLog } from '../../services/audit.service';

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function signAccessToken(userId: string, email: string, roles: RoleName[]): string {
  return jwt.sign({ sub: userId, email, roles, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
  });
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  const isProd = env.NODE_ENV === 'production';
  res.cookie('edusphere_access', accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 15 * 60 * 1000,
  });
  res.cookie('edusphere_refresh', refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie('edusphere_access', { path: '/' });
  res.clearCookie('edusphere_refresh', { path: '/api/v1/auth' });
}

export async function registerLearner(input: {
  fullName: string;
  email: string;
  password: string;
  requestId?: string;
}) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError({
      statusCode: 409,
      code: 'DUPLICATE_EMAIL',
      message: 'An account with this email may already exist. Please sign in or reset your password.',
      fieldErrors: { email: ['An account with this email may already exist.'] },
    });
  }

  const learnerRole = await prisma.role.findUnique({ where: { code: 'LEARNER' } });
  if (!learnerRole) {
    throw Errors.databaseUnavailable();
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const rawVerifyToken = crypto.randomBytes(32).toString('hex');

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email: normalizedEmail,
        fullName: input.fullName.trim(),
        passwordHash,
        isActive: true,
        isEmailVerified: false,
        roles: { create: { roleId: learnerRole.id } },
        profile: { create: { timezone: 'Asia/Kolkata' } },
        notificationPreference: { create: {} },
        emailVerificationTokens: {
          create: {
            tokenHash: hashToken(rawVerifyToken),
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        },
      },
      select: { id: true, email: true, fullName: true, isEmailVerified: true },
    });

    await enqueueOutboxEvent({
      eventType: 'EMAIL_SEND',
      dedupKey: `welcome-verify:${created.id}`,
      payload: {
        template: 'WELCOME_VERIFY',
        toEmail: created.email,
        toName: created.fullName,
        verifyToken: rawVerifyToken,
      },
      tx,
    });

    await recordAuditLog({
      actorId: created.id,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: created.id,
      requestId: input.requestId,
      tx,
    });

    return created;
  });

  return { user, roles: ['LEARNER'] as RoleName[] };
}

export async function loginUser(input: {
  email: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
  requestId?: string;
}) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      roles: { include: { role: { select: { code: true } } } },
    },
  });

  if (!user) {
    throw Errors.invalidCredentials();
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw Errors.invalidCredentials();
  }

  if (!user.isActive) {
    throw Errors.accountInactive();
  }

  const roles = user.roles.map((r) => r.role.code as RoleName);
  const accessToken = signAccessToken(user.id, user.email, roles);
  const rawRefreshToken = crypto.randomBytes(48).toString('hex');
  const familyId = crypto.randomUUID();

  await prisma.$transaction(async (tx) => {
    await tx.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(rawRefreshToken),
        familyId,
        userAgent: input.userAgent?.slice(0, 250),
        ipAddress: input.ipAddress,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await recordAuditLog({
      actorId: user.id,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.id,
      requestId: input.requestId,
      ipAddress: input.ipAddress,
      tx,
    });
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      isEmailVerified: user.isEmailVerified,
      roles,
    },
    accessToken,
    refreshToken: rawRefreshToken,
  };
}

export async function rotateRefreshSession(rawRefreshToken: string, userAgent?: string, ipAddress?: string) {
  if (!rawRefreshToken) {
    throw Errors.sessionExpired();
  }
  const tokenHash = hashToken(rawRefreshToken);
  const session = await prisma.refreshSession.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: { roles: { include: { role: { select: { code: true } } } } },
      },
    },
  });

  if (!session) {
    throw Errors.sessionExpired();
  }

  // Reuse detection: if already revoked, revoke entire family
  if (session.revokedAt) {
    await prisma.refreshSession.updateMany({
      where: { familyId: session.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw Errors.sessionExpired();
  }

  if (session.expiresAt < new Date()) {
    throw Errors.sessionExpired();
  }

  if (!session.user.isActive) {
    throw Errors.accountInactive();
  }

  const roles = session.user.roles.map((r) => r.role.code as RoleName);
  const newAccessToken = signAccessToken(session.user.id, session.user.email, roles);
  const newRawRefreshToken = crypto.randomBytes(48).toString('hex');
  const newTokenHash = hashToken(newRawRefreshToken);

  await prisma.$transaction(async (tx) => {
    const created = await tx.refreshSession.create({
      data: {
        userId: session.userId,
        tokenHash: newTokenHash,
        familyId: session.familyId,
        userAgent: userAgent?.slice(0, 250),
        ipAddress,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    await tx.refreshSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date(), replacedByTokenId: created.id },
    });
  });

  return {
    user: {
      id: session.user.id,
      email: session.user.email,
      fullName: session.user.fullName,
      isEmailVerified: session.user.isEmailVerified,
      roles,
    },
    accessToken: newAccessToken,
    refreshToken: newRawRefreshToken,
  };
}
