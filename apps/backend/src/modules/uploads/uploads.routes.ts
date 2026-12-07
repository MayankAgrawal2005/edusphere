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
    const asset = await prisma.fileAsset.findUnique({ where: { id: assetId } });
    if (!asset) throw Errors.notFound('File');

    const isOwner = asset.uploadedById === req.user!.id;
    const isStaff = req.user!.roles.some((r) => ['ADMIN', 'INSTRUCTOR', 'ASSESSOR', 'COURSE_AUTHOR'].includes(r));
    if (!asset.isPublic && !isOwner && !isStaff) {
      throw Errors.accessDenied('You do not have permission to download this file.');
    }

    const signedUrl = await createSignedDownloadUrl(asset.bucket, asset.storagePath, 300);
    sendSuccess(res, { signedUrl, expiresInSeconds: 300 });
  } catch (err) {
    next(err);
  }
});

export default router;
