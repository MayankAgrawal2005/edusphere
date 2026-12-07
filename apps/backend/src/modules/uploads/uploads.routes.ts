import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../../config/prisma';
import { requireAuth } from '../../middleware/auth';
import { sendSuccess } from '../../utils/response';
import { AppError, Errors } from '../../utils/errors';
import {
  createSignedDownloadUrl,
  uploadToSupabaseStorage,
} from '../../integrations/supabase.storage';

const router = Router();

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/zip',
  'application/x-zip-compressed',
  'image/png',
  'image/jpeg',
  'image/webp',
  'video/mp4',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES },
});

router.post('/uploads', requireAuth, upload.single('file'), async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'Please select a file to upload.',
      });
    }
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw Errors.unsupportedFileType(['PDF', 'TXT', 'MD', 'ZIP', 'PNG', 'JPG', 'WEBP', 'MP4']);
    }

    const isPublic = req.body?.purpose === 'thumbnail';
    const folder = isPublic ? 'thumbnails' : `users/${req.user!.id}`;
    const stored = await uploadToSupabaseStorage({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      folder,
      isPublic,
    });

    const asset = await prisma.fileAsset.create({
      data: {
        bucket: stored.bucket,
        storagePath: stored.storagePath,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        isPublic,
        uploadedById: req.user!.id,
      },
    });

    sendSuccess(
      res,
      {
        asset,
        publicUrl: stored.publicUrl ?? null,
        message: 'File uploaded successfully.',
      },
      201
    );
  } catch (err) {
    next(err);
  }
});

router.get('/uploads/:assetId/signed-url', requireAuth, async (req, res, next) => {
  try {
    const assetId = String(req.params.assetId);
    const asset = await prisma.fileAsset.findUnique({
      where: { id: assetId },
      include: {
        submissionAttachments: {
          include: {
            submission: {
              include: {
                assignment: { select: { courseId: true } },
              },
            },
          },
        },
      },
    });
    if (!asset) throw Errors.notFound('File');

    const userId = req.user!.id;
    const roles = req.user!.roles;
    const isAdmin = roles.includes('ADMIN');
    const isOwner = asset.uploadedById === userId;

    let authorized = asset.isPublic || isAdmin || isOwner;

    if (!authorized && asset.submissionAttachments.length > 0) {
      // Private assignment submission attachment: only submitter, admin, or active assigned ASSESSOR/INSTRUCTOR
      const eligibleStaffRoles = roles.filter((r): r is 'ASSESSOR' | 'INSTRUCTOR' =>
        r === 'ASSESSOR' || r === 'INSTRUCTOR'
      );

      for (const att of asset.submissionAttachments) {
        if (att.submission.userId === userId) {
          authorized = true;
          break;
        }
        if (eligibleStaffRoles.length > 0) {
          const staffAssignment = await prisma.courseStaffAssignment.findFirst({
            where: {
              courseId: att.submission.assignment.courseId,
              userId,
              roleCode: { in: eligibleStaffRoles },
            },
          });
          if (staffAssignment) {
            authorized = true;
            break;
          }
        }
      }
    }

    if (!authorized && asset.submissionAttachments.length === 0) {
      // Check if it's a lesson resource or lesson video
      const lessonResource = await prisma.lessonResource.findFirst({
        where: { fileAssetId: assetId },
        include: { lesson: { include: { topic: { select: { courseId: true } } } } },
      });
      const lessonVideo = !lessonResource
        ? await prisma.lesson.findFirst({
            where: { videoAssetId: assetId, isDeleted: false },
            include: { topic: { select: { courseId: true } } },
          })
        : null;

      const courseId = lessonResource?.lesson.topic.courseId ?? lessonVideo?.topic.courseId;
      if (courseId) {
        const [enrollment, staff, course] = await Promise.all([
          prisma.enrollment.findFirst({
            where: { userId, courseId, status: { in: ['ACTIVE', 'COMPLETED'] } },
          }),
          prisma.courseStaffAssignment.findFirst({ where: { userId, courseId } }),
          prisma.course.findFirst({ where: { id: courseId, authorId: userId } }),
        ]);
        if (enrollment || staff || course) {
          authorized = true;
        }
      }
    }

    if (!authorized) {
      throw Errors.accessDenied('You do not have permission to download this file.');
    }

    const signedUrl = await createSignedDownloadUrl(asset.bucket, asset.storagePath, 300);
    sendSuccess(res, {
      signedUrl,
      fileName: asset.originalName,
      mimeType: asset.mimeType,
      expiresInSeconds: 300,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
