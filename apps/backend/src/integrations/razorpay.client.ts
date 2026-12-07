import Razorpay from 'razorpay';
import crypto from 'crypto';
import { env } from '../config/env';
import { AppError } from '../utils/errors';

let cachedRazorpay: Razorpay | null = null;

export function getRazorpayClient(): Razorpay {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError({
      statusCode: 503,
      code: 'PAYMENT_VERIFICATION_FAILED',
      message: 'Payment gateway is not configured in this environment. Contact the administrator.',
    });
  }
  if (!env.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
    throw new AppError({
      statusCode: 400,
      code: 'PAYMENT_VERIFICATION_FAILED',
      message: 'Only Razorpay test-mode credentials (rzp_test_*) are permitted in EduSphere.',
    });
  }
  if (!cachedRazorpay) {
    cachedRazorpay = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
  }
  return cachedRazorpay;
}

export function verifyRazorpayCheckoutSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET || env.RAZORPAY_KEY_SECRET;
  if (!secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(params.signature, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(rawBody: Buffer, signature: string): boolean {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !signature) return false;
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
