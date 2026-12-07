import { Router } from 'express';
import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { requireAuth, requireRoles } from '../../middleware/auth';
import { sendSuccess } from '../../utils/response';
import { AppError, Errors } from '../../utils/errors';
import { checkCertificateEligibility } from '../../services/policy.service';
import { enqueueOutboxEvent } from '../../services/outbox.service';
import { recordAuditLog } from '../../services/audit.service';

const router = Router();

// Learner: list own certificates
router.get('/certificates', requireAuth, async (req, res, next) => {
  try {
    const certificates = await prisma.certificate.findMany({
      where: { userId: req.user!.id },
      orderBy: { issuedAt: 'desc' },
      include: {
        course: { select: { id: true, title: true, slug: true } },
      },
    });
    sendSuccess(res, { certificates });
  } catch (err) {
    next(err);
  }
});

// Public verification endpoint
router.get('/certificates/verify/:certificateNumber', async (req, res, next) => {
  try {
    const certNumber = String(req.params.certificateNumber);
    const certificate = await prisma.certificate.findUnique({
      where: { certificateNumber: certNumber },
      include: {
        user: { select: { fullName: true } },
        course: { select: { title: true, difficulty: true } },
        revocationHistory: { orderBy: { revokedAt: 'desc' }, take: 1 },
      },
    });
    if (!certificate) throw Errors.notFound('Certificate');

    sendSuccess(res, {
      valid: !certificate.isRevoked,
      certificate: {
        certificateNumber: certificate.certificateNumber,
        learnerName: certificate.user.fullName,
        courseTitle: certificate.course.title,
        issuedAt: certificate.issuedAt,
        isRevoked: certificate.isRevoked,
        revokedAt: certificate.revokedAt,
        revocationReason: certificate.revocationHistory[0]?.reason ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Claim / Issue Certificate (atomic & idempotent, strictly validates eligibility!)
router.post('/certificates/claim/:enrollmentId', requireAuth, async (req, res, next) => {
  try {
    const enrollmentId = String(req.params.enrollmentId);
    const enrollmentOwner = await prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      select: { userId: true },
    });
    if (!enrollmentOwner) throw Errors.notFound('Enrollment');
    if (enrollmentOwner.userId !== req.user!.id) {
      throw Errors.accessDenied('You can only claim certificates for your own enrollments.');
    }

    const { eligible, reasons, enrollment } = await checkCertificateEligibility(enrollmentId);
    if (!eligible || !enrollment) {
      throw Errors.certificateNotEligible(reasons.join(' '));
    }

    if (enrollment.certificate) {
      sendSuccess(res, {
        certificate: enrollment.certificate,
        message: 'Your certificate is ready to download.',
      });
      return;
    }

    const certNumber = `EDU-${new Date().getUTCFullYear()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const certificate = await prisma.$transaction(async (tx) => {
      const existing = await tx.certificate.findUnique({ where: { enrollmentId } });
      if (existing) return existing;

      await tx.enrollment.update({
        where: { id: enrollmentId },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });

      await tx.courseCompletion.upsert({
        where: { enrollmentId },
        update: {},
        create: {
          enrollmentId,
          policySnapshot: { verifiedAt: new Date().toISOString() },
        },
      });

      const created = await tx.certificate.create({
        data: {
          certificateNumber: certNumber,
          enrollmentId,
          userId: req.user!.id,
          courseId: enrollment.courseId,
          policyVersion: enrollment.course.certificateRequirement?.policyVersion ?? 1,
        },
      });

      await enqueueOutboxEvent({
        eventType: 'EMAIL_SEND',
        dedupKey: `cert:${created.id}`,
        payload: {
          template: 'CERTIFICATE_ISSUED',
          toEmail: req.user!.email,
          toName: req.user!.fullName,
          courseTitle: enrollment.course.title,
          certificateNumber: certNumber,
        },
        tx,
      });

      return created;
    });

    sendSuccess(
      res,
      {
        certificate,
        message: 'Your certificate is ready to download.',
      },
      201
    );
  } catch (err) {
    next(err);
  }
});

// Download Professional PDF Certificate with QR Code
router.get('/certificates/:certificateId/download', requireAuth, async (req, res, next) => {
  try {
    const certificateId = String(req.params.certificateId);
    const cert = await prisma.certificate.findUnique({
      where: { id: certificateId },
      include: {
        user: { select: { fullName: true } },
        course: { select: { title: true } },
      },
    });
    if (!cert) throw Errors.notFound('Certificate');
    if (cert.userId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
      throw Errors.accessDenied();
    }
    if (cert.isRevoked) {
      throw new AppError({
        statusCode: 400,
        code: 'CERTIFICATE_NOT_ELIGIBLE',
        message: 'This certificate has been revoked and cannot be downloaded.',
      });
    }

    const verifyUrl = `${env.FRONTEND_URL}/verify/${cert.certificateNumber}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 120, margin: 1 });
    const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${cert.certificateNumber}.pdf"`);

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 48 });
    doc.pipe(res);

    doc.rect(24, 24, doc.page.width - 48, doc.page.height - 48).lineWidth(2).stroke('#4F46E5');
    doc.fontSize(14).fillColor('#4F46E5').text('EDUSPHERE LEARNING PLATFORM', { align: 'center' });
    doc.moveDown(0.8);
    doc.fontSize(32).fillColor('#0F172A').text('Certificate of Completion', { align: 'center' });
    doc.moveDown(1);
    doc.fontSize(14).fillColor('#475569').text('This certifies that', { align: 'center' });
    doc.moveDown(0.4);
    doc.fontSize(26).fillColor('#0F172A').text(cert.user.fullName, { align: 'center' });
    doc.moveDown(0.6);
    doc.fontSize(14).fillColor('#475569').text('has successfully completed the course', { align: 'center' });
    doc.moveDown(0.4);
    doc.fontSize(20).fillColor('#4F46E5').text(cert.course.title, { align: 'center' });
    doc.moveDown(1.5);
    doc.fontSize(11).fillColor('#64748B').text(`Certificate Number: ${cert.certificateNumber}`, 60, 440);
    doc.text(`Issued On: ${cert.issuedAt.toISOString().slice(0, 10)} (UTC)`, 60, 458);
    doc.text(`Verify at: ${verifyUrl}`, 60, 476);
    doc.image(qrBuffer, doc.page.width - 170, 405, { width: 100 });

    doc.end();
  } catch (err) {
    next(err);
  }
});

// Admin: Revoke Certificate with audited reason
router.post(
  '/certificates/:certificateId/revoke',
  requireAuth,
  requireRoles('ADMIN'),
  async (req, res, next) => {
    try {
      const certificateId = String(req.params.certificateId);
      const reason = String(req.body?.reason ?? '').trim();
      if (reason.length < 5) {
        throw new AppError({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: 'Please provide a reason for revoking this certificate.',
        });
      }

      const cert = await prisma.certificate.findUnique({ where: { id: certificateId } });
      if (!cert) throw Errors.notFound('Certificate');

      const updated = await prisma.$transaction(async (tx) => {
        const c = await tx.certificate.update({
          where: { id: certificateId },
          data: { isRevoked: true, revokedAt: new Date() },
        });
        await tx.certificateRevocationHistory.create({
          data: { certificateId, actorId: req.user!.id, reason },
        });
        await recordAuditLog({
          actorId: req.user!.id,
          action: 'CERTIFICATE_REVOKED',
          entityType: 'Certificate',
          entityId: certificateId,
          details: { reason },
          tx,
        });
        return c;
      });

      sendSuccess(res, { certificate: updated, message: 'Certificate has been revoked.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
