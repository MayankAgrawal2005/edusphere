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

// Learner: check detailed certificate eligibility checklist
router.get('/certificates/eligibility/:enrollmentId', requireAuth, async (req, res, next) => {
  try {
    const enrollmentId = String(req.params.enrollmentId);
    const enrollmentOwner = await prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      select: { userId: true },
    });
    if (!enrollmentOwner) throw Errors.notFound('Enrollment');
    if (enrollmentOwner.userId !== req.user!.id && !req.user!.roles.includes('ADMIN')) {
      throw Errors.accessDenied('You can only check eligibility for your own enrollments.');
    }

    const { eligible, reasons, summary } = await checkCertificateEligibility(enrollmentId);
    sendSuccess(res, {
      eligible,
      reasons,
      summary: {
        lessonCompletion: summary.lessonCompletion,
        assessmentCompletion: summary.assessmentCompletion,
        assignmentCompletion: summary.assignmentCompletion,
        academicStatus: summary.academicStatus,
        academicStatusLabel: summary.academicStatusLabel,
        certificateStatus: summary.certificateStatus,
        missingRequirements: summary.missingRequirements,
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

// Download Premium Landscape A4 PDF Certificate with QR Code
router.get('/certificates/:certificateId/download', requireAuth, async (req, res, next) => {
  try {
    const certificateId = String(req.params.certificateId);
    const cert = await prisma.certificate.findUnique({
      where: { id: certificateId },
      include: {
        user: { select: { fullName: true } },
        course: {
          select: {
            title: true,
            durationMinutes: true,
            author: { select: { fullName: true } },
          },
        },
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

    const baseUrl = (env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const verifyUrl = `${baseUrl}/verify/${cert.certificateNumber}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 140,
      margin: 1,
      color: { dark: '#18181B', light: '#FFFFFF' },
    });
    const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${cert.certificateNumber}.pdf"`);

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
    doc.pipe(res);

    const w = doc.page.width;
    const h = doc.page.height;

    // Ivory background
    doc.rect(0, 0, w, h).fill('#FFFDF9');

    // Outer Charcoal & Inner Gold double border
    doc.rect(20, 20, w - 40, h - 40).lineWidth(2.5).stroke('#18181B');
    doc.rect(28, 28, w - 56, h - 56).lineWidth(1).stroke('#B45309');

    // Ornamental corner accents in Teal
    const cLen = 22;
    doc.lineWidth(3).strokeColor('#0D9488');
    // Top-left
    doc.moveTo(20, 20 + cLen).lineTo(20, 20).lineTo(20 + cLen, 20).stroke();
    // Top-right
    doc.moveTo(w - 20 - cLen, 20).lineTo(w - 20, 20).lineTo(w - 20, 20 + cLen).stroke();
    // Bottom-left
    doc.moveTo(20, h - 20 - cLen).lineTo(20, h - 20).lineTo(20 + cLen, h - 20).stroke();
    // Bottom-right
    doc.moveTo(w - 20 - cLen, h - 20).lineTo(w - 20, h - 20).lineTo(w - 20, h - 20 - cLen).stroke();

    // Subtle watermark
    doc.save();
    doc.opacity(0.05);
    doc.fontSize(72).fillColor('#0D9488').text('EDUSPHERE', 0, h / 2 - 40, { align: 'center', width: w });
    doc.restore();

    // Header badge
    doc.fontSize(12).fillColor('#0D9488').text('EDUSPHERE LEARNING PLATFORM', 0, 56, {
      align: 'center',
      width: w,
      characterSpacing: 3,
    });

    // Achievement emblem line
    doc.moveTo(w / 2 - 60, 80).lineTo(w / 2 + 60, 80).lineWidth(1.5).stroke('#B45309');

    doc.fontSize(34).fillColor('#18181B').text('Certificate of Completion', 0, 96, {
      align: 'center',
      width: w,
    });

    doc.fontSize(13).fillColor('#64748B').text('THIS IS PROUDLY PRESENTED TO', 0, 152, {
      align: 'center',
      width: w,
      characterSpacing: 1.5,
    });

    // Learner Name (handles long names cleanly)
    doc.fontSize(30).fillColor('#0D9488').text(cert.user.fullName, 70, 182, {
      align: 'center',
      width: w - 140,
    });

    doc.fontSize(13).fillColor('#475569').text(
      'for successfully fulfilling all curriculum, assessment, and assignment requirements of',
      70,
      234,
      { align: 'center', width: w - 140 }
    );

    // Course Title
    doc.fontSize(22).fillColor('#18181B').text(cert.course.title, 70, 266, {
      align: 'center',
      width: w - 140,
    });

    const durationHours = Math.max(1, Math.round((cert.course.durationMinutes || 60) / 60));
    doc.fontSize(11).fillColor('#64748B').text(
      `Estimated Duration: ${durationHours} hour(s)  |  Authored by ${cert.course.author?.fullName ?? 'EduSphere Faculty'}`,
      70,
      308,
      { align: 'center', width: w - 140 }
    );

    const issuedIST = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(cert.issuedAt);

    // Footer Left: Authorization & Date
    doc.moveTo(64, 442).lineTo(250, 442).lineWidth(1).stroke('#CBD5E1');
    doc.fontSize(11).fillColor('#18181B').text('EduSphere Academic Governance', 64, 450);
    doc.fontSize(10).fillColor('#64748B').text(`Issued on ${issuedIST} (IST)`, 64, 466);

    // Footer Center: Certificate ID & Verify URL
    doc.fontSize(10).fillColor('#18181B').text(`Certificate No: ${cert.certificateNumber}`, 280, 450);
    doc.fontSize(9).fillColor('#0D9488').text(`Verify: ${verifyUrl}`, 280, 466, { width: 340 });

    // Footer Right: QR Code
    doc.rect(w - 168, 396, 108, 108).fill('#FFFFFF').stroke('#E2E8F0');
    doc.image(qrBuffer, w - 162, 402, { width: 96, height: 96 });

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
