import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { requireAuth } from '../../middleware/auth';
import { authRateLimiter } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/response';
import { AppError, Errors } from '../../utils/errors';
import { enqueueOutboxEvent } from '../../services/outbox.service';
import { recordAuditLog } from '../../services/audit.service';
import {
  clearAuthCookies,
  hashToken,
  loginUser,
  registerLearner,
  rotateRefreshSession,
  setAuthCookies,
  signAccessToken,
} from './auth.service';
import { RoleName } from '@edusphere/shared';

const router = Router();

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Please enter your full name (at least 2 characters).').max(120),
    email: z
      .string()
      .trim()
      .min(1, 'Please enter your email address.')
      .email('Please enter a valid email address, such as name@example.com.'),
    password: z.string().min(8, 'Your password must contain at least 8 characters.').max(128),
    confirmPassword: z.string().optional(),
  })
  .refine((data) => !data.confirmPassword || data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Your passwords do not match. Please enter the same password in both fields.',
  });

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Please enter your email address.')
    .email('Please enter a valid email address, such as name@example.com.'),
  password: z.string().min(1, 'Please enter your password.'),
});

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Please enter your email address.')
    .email('Please enter a valid email address, such as name@example.com.'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Invalid or missing password reset token.'),
  password: z.string().min(8, 'Your password must contain at least 8 characters.').max(128),
});

const acceptInviteSchema = z.object({
  token: z.string().min(10, 'Invalid or missing invitation token.'),
  password: z.string().min(8, 'Your password must contain at least 8 characters.').max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Please enter your current password.'),
  newPassword: z.string().min(8, 'Your new password must contain at least 8 characters.').max(128),
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120).optional(),
  headline: z.string().trim().max(160).optional(),
  bio: z.string().trim().max(1000).optional(),
  phone: z.string().trim().max(25).optional(),
});

router.post('/register', authRateLimiter, validateBody(registerSchema), async (req, res, next) => {
  try {
    const result = await registerLearner({
      fullName: req.body.fullName,
      email: req.body.email,
      password: req.body.password,
      requestId: res.locals.requestId,
    });
    const accessToken = signAccessToken(result.user.id, result.user.email, result.roles);
    const rawRefresh = crypto.randomBytes(48).toString('hex');
    await prisma.refreshSession.create({
      data: {
        userId: result.user.id,
        tokenHash: hashToken(rawRefresh),
        familyId: crypto.randomUUID(),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    setAuthCookies(res, accessToken, rawRefresh);
    sendSuccess(
      res,
      {
        user: { ...result.user, roles: result.roles },
        message: 'Your account has been created successfully.',
      },
      201
    );
  } catch (err) {
    next(err);
  }
});

router.post('/login', authRateLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const result = await loginUser({
      email: req.body.email,
      password: req.body.password,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
      requestId: res.locals.requestId,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    sendSuccess(res, { user: result.user });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.edusphere_refresh as string;
    const result = await rotateRefreshSession(rawRefresh, req.headers['user-agent'], req.ip);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    sendSuccess(res, { user: result.user });
  } catch (err) {
    clearAuthCookies(res);
    next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.edusphere_refresh;
    if (typeof rawRefresh === 'string' && rawRefresh.length > 0) {
      await prisma.refreshSession.updateMany({
        where: { tokenHash: hashToken(rawRefresh), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    clearAuthCookies(res);
    sendSuccess(res, { message: 'You have been signed out successfully.' });
  } catch (err) {
    next(err);
  }
});

router.post('/logout-all', requireAuth, async (req, res, next) => {
  try {
    await prisma.refreshSession.updateMany({
      where: { userId: req.user!.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    clearAuthCookies(res);
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'USER_LOGOUT_ALL',
      entityType: 'User',
      entityId: req.user!.id,
      requestId: res.locals.requestId,
    });
    sendSuccess(res, { message: 'All active sessions have been signed out.' });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', authRateLimiter, validateBody(forgotPasswordSchema), async (req, res, next) => {
  try {
    const email = (req.body.email as string).toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && user.isActive) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      await enqueueOutboxEvent({
        eventType: 'EMAIL_SEND',
        dedupKey: `pwd-reset:${user.id}:${Date.now()}`,
        payload: {
          template: 'PASSWORD_RESET',
          toEmail: user.email,
          toName: user.fullName,
          resetToken: rawToken,
        },
      });
    }
    // Never reveal whether email is registered
    sendSuccess(res, {
      message: 'If an account matches that email address, password reset instructions have been sent.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authRateLimiter, validateBody(resetPasswordSchema), async (req, res, next) => {
  try {
    const tokenHash = hashToken(req.body.token);
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'This password reset link is invalid or has expired. Please request a new one.',
      });
    }

    const passwordHash = await bcrypt.hash(req.body.password, 10);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
      await tx.refreshSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    sendSuccess(res, { message: 'Your password has been updated successfully. You can now sign in.' });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-email', async (req, res, next) => {
  try {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    if (!token) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'Verification token is required.',
      });
    }
    const record = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'This verification link is invalid or has expired.',
      });
    }
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { isEmailVerified: true } }),
      prisma.emailVerificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ]);
    sendSuccess(res, { message: 'Your email address has been verified successfully.' });
  } catch (err) {
    next(err);
  }
});

router.get('/invitation-info', async (req, res, next) => {
  try {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!token) {
      sendSuccess(res, { valid: false, status: 'INVALID' });
      return;
    }
    const invite = await prisma.staffInvitation.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { fullName: true, email: true, roleCode: true, acceptedAt: true, expiresAt: true },
    });
    if (!invite) {
      sendSuccess(res, { valid: false, status: 'INVALID' });
      return;
    }
    if (invite.acceptedAt) {
      sendSuccess(res, { valid: false, status: 'USED', fullName: invite.fullName, roleCode: invite.roleCode });
      return;
    }
    if (invite.expiresAt < new Date()) {
      sendSuccess(res, { valid: false, status: 'EXPIRED', fullName: invite.fullName, roleCode: invite.roleCode });
      return;
    }
    sendSuccess(res, {
      valid: true,
      status: 'VALID',
      fullName: invite.fullName,
      email: invite.email,
      roleCode: invite.roleCode,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/accept-invitation', validateBody(acceptInviteSchema), async (req, res, next) => {
  try {
    const invite = await prisma.staffInvitation.findUnique({
      where: { tokenHash: hashToken(req.body.token) },
    });
    if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'This staff invitation is invalid or has expired. Ask your administrator for a new invitation.',
      });
    }
    const role = await prisma.role.findUnique({ where: { code: invite.roleCode } });
    if (!role) throw Errors.databaseUnavailable();

    const passwordHash = await bcrypt.hash(req.body.password, 10);
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.upsert({
        where: { email: invite.email },
        update: { passwordHash, fullName: invite.fullName, isActive: true, isEmailVerified: true },
        create: {
          email: invite.email,
          fullName: invite.fullName,
          passwordHash,
          isActive: true,
          isEmailVerified: true,
          profile: { create: { timezone: 'Asia/Kolkata' } },
          notificationPreference: { create: {} },
        },
      });
      await tx.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        update: {},
        create: { userId: user.id, roleId: role.id, assignedBy: invite.invitedById },
      });
      await tx.staffInvitation.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
    });

    sendSuccess(res, { message: 'Your staff account has been activated. You can now sign in.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        isEmailVerified: true,
        lastLoginAt: true,
        profile: true,
        roles: { include: { role: { select: { code: true, name: true } } } },
      },
    });
    if (!user) throw Errors.sessionExpired();
    sendSuccess(res, {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      isEmailVerified: user.isEmailVerified,
      lastLoginAt: user.lastLoginAt,
      profile: user.profile,
      roles: user.roles.map((r) => r.role.code as RoleName),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', requireAuth, validateBody(updateProfileSchema), async (req, res, next) => {
  try {
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(req.body.fullName ? { fullName: req.body.fullName } : {}),
        profile: {
          upsert: {
            create: {
              headline: req.body.headline,
              bio: req.body.bio,
              phone: req.body.phone,
            },
            update: {
              ...(req.body.headline !== undefined ? { headline: req.body.headline } : {}),
              ...(req.body.bio !== undefined ? { bio: req.body.bio } : {}),
              ...(req.body.phone !== undefined ? { phone: req.body.phone } : {}),
            },
          },
        },
      },
      select: { id: true, fullName: true, email: true, profile: true },
    });
    sendSuccess(res, { user: updated, message: 'Your profile has been updated successfully.' });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, validateBody(changePasswordSchema), async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw Errors.sessionExpired();
    const valid = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError({
        statusCode: 400,
        code: 'INVALID_CREDENTIALS',
        message: 'Your current password is incorrect. Please check and try again.',
        fieldErrors: { currentPassword: ['Current password is incorrect.'] },
      });
    }
    const newHash = await bcrypt.hash(req.body.newPassword, 10);
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash: newHash } }),
      prisma.refreshSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    sendSuccess(res, { message: 'Your password has been updated successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
