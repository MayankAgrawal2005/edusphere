import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';

export interface EmailSendPayload {
  template: string;
  toEmail: string;
  toName: string;
  subject?: string;
  htmlContent?: string;
  verifyToken?: string;
  resetToken?: string;
  inviteToken?: string;
  courseTitle?: string;
  certificateNumber?: string;
}

function getPublicFrontendUrl(): string {
  return (env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

function buildEmailContent(payload: EmailSendPayload): { subject: string; htmlContent: string } {
  if (payload.subject && payload.htmlContent) {
    return { subject: payload.subject, htmlContent: payload.htmlContent };
  }

  const baseUrl = getPublicFrontendUrl();

  switch (payload.template) {
    case 'WELCOME_VERIFY':
      return {
        subject: 'Welcome to EduSphere — Verify your email address',
        htmlContent: `<p>Hello ${payload.toName},</p><p>Welcome to EduSphere! Please verify your email using this link: <a href="${baseUrl}/verify-email?token=${payload.verifyToken ?? ''}">Verify Email</a></p>`,
      };
    case 'PASSWORD_RESET':
      return {
        subject: 'EduSphere — Password Reset Request',
        htmlContent: `<p>Hello ${payload.toName},</p><p>Reset your password using this link (valid for 1 hour): <a href="${baseUrl}/reset-password?token=${payload.resetToken ?? ''}">Reset Password</a></p>`,
      };
    case 'STAFF_INVITATION':
      return {
        subject: 'You are invited to join EduSphere Staff',
        htmlContent: `<p>Hello ${payload.toName},</p><p>You have been invited to join EduSphere. Activate your staff account and set your password here (valid for 72 hours): <a href="${baseUrl}/activate-account?token=${payload.inviteToken ?? ''}">Activate Account</a></p>`,
      };
    case 'ENROLLMENT_CONFIRMED':
      return {
        subject: `Enrollment Confirmed: ${payload.courseTitle ?? 'Your Course'}`,
        htmlContent: `<p>Hello ${payload.toName},</p><p>You have successfully enrolled in <strong>${payload.courseTitle ?? 'your course'}</strong>. Visit My Learning to begin.</p>`,
      };
    case 'CERTIFICATE_ISSUED':
      return {
        subject: `Certificate Issued: ${payload.courseTitle ?? 'Course Completion'}`,
        htmlContent: `<p>Congratulations ${payload.toName}!</p><p>Your certificate (${payload.certificateNumber ?? ''}) for <strong>${payload.courseTitle ?? ''}</strong> is ready to download from your dashboard.</p>`,
      };
    default:
      return {
        subject: payload.subject ?? 'EduSphere Notification',
        htmlContent: payload.htmlContent ?? `<p>Hello ${payload.toName}, you have a new update in EduSphere.</p>`,
      };
  }
}

export async function deliverTransactionalEmail(
  payload: EmailSendPayload
): Promise<{ status: 'SUCCESS' | 'SANDBOX'; messageId?: string; recipient: string }> {
  const { subject, htmlContent } = buildEmailContent(payload);

  const mode = env.EMAIL_MODE;
  const hasApiKey = Boolean(env.BREVO_API_KEY);
  const isSyntheticDomain = payload.toEmail.toLowerCase().endsWith('.test');

  // Sandbox mode, missing API key, or synthetic .test addresses never send external email
  if (mode === 'sandbox' || !hasApiKey || isSyntheticDomain) {
    await prisma.integrationActivity.create({
      data: {
        provider: 'BREVO',
        operation: `EMAIL:${payload.template}`,
        status: 'SANDBOX',
        referenceId: payload.toEmail,
        message: `Sandbox email recorded (${subject})`,
        metadataJson: { to: payload.toEmail, template: payload.template, subject, mode },
      },
    });
    return { status: 'SANDBOX', recipient: payload.toEmail };
  }

  // Controlled test delivery mode sends ONLY to EMAIL_TEST_RECIPIENT; live mode sends to actual payload.toEmail
  const targetEmail =
    mode === 'test' && env.EMAIL_TEST_RECIPIENT ? env.EMAIL_TEST_RECIPIENT : payload.toEmail;

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': env.BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender: { name: env.BREVO_SENDER_NAME, email: env.BREVO_SENDER_EMAIL },
      to: [{ email: targetEmail, name: payload.toName }],
      subject,
      htmlContent,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => 'Brevo API error');
    logger.error({ status: res.status, template: payload.template }, 'Brevo email delivery failed');
    await prisma.integrationActivity.create({
      data: {
        provider: 'BREVO',
        operation: `EMAIL:${payload.template}`,
        status: 'FAILED',
        referenceId: targetEmail,
        message: `Brevo delivery failed (${res.status})`,
      },
    });
    throw new Error(`Brevo delivery failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json().catch(() => ({}))) as { messageId?: string };
  await prisma.integrationActivity.create({
    data: {
      provider: 'BREVO',
      operation: `EMAIL:${payload.template}`,
      status: 'SUCCESS',
      referenceId: data.messageId ?? targetEmail,
      message: `Delivered email (${subject}) to ${targetEmail}`,
      metadataJson: { to: targetEmail, mode, messageId: data.messageId ?? null },
    },
  });

  return { status: 'SUCCESS', messageId: data.messageId, recipient: targetEmail };
}
