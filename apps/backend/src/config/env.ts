import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_NAME: z.string().default('EduSphere'),
  APP_TIMEZONE: z.string().default('Asia/Kolkata'),
  FRONTEND_URL: z.string().default('http://localhost:3000'),
  BACKEND_URL: z.string().default('http://localhost:4000'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),

  DATABASE_URL: z.string().optional().default(''),
  DIRECT_URL: z.string().optional().default(''),
  DATABASE_CA_CERT_PATH: z.string().optional().default(''),
  TEST_DATABASE_URL: z.string().optional().default(''),
  TEST_DIRECT_URL: z.string().optional().default(''),

  JWT_ACCESS_SECRET: z.string().min(16).optional().default('dev-only-access-secret-change-in-prod-32chars'),
  JWT_REFRESH_SECRET: z.string().min(16).optional().default('dev-only-refresh-secret-change-in-prod-32chars'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL: z.string().default('7d'),
  COOKIE_SECRET: z.string().min(16).optional().default('dev-only-cookie-secret-change-in-prod'),

  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  SUPABASE_PUBLIC_BUCKET: z.string().default('course-thumbnails'),
  SUPABASE_PRIVATE_BUCKET: z.string().default('learning-assets'),

  BREVO_API_KEY: z.string().optional().default(''),
  BREVO_SENDER_EMAIL: z.string().default('noreply@edusphere.test'),
  BREVO_SENDER_NAME: z.string().default('EduSphere'),
  EMAIL_MODE: z.enum(['sandbox', 'test', 'live']).default('sandbox'),
  EMAIL_TEST_RECIPIENT: z.string().optional().default(''),

  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),
  RAZORPAY_MODE: z.enum(['test']).default('test'),

  REDIS_URL: z.string().optional().default(''),
  PYTHON_SERVICE_URL: z.string().default('http://localhost:8000'),
  INTERNAL_SERVICE_TOKEN: z.string().default('dev-internal-service-token-change-me'),

  ENABLE_DEMO_SEED: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  DEMO_PASSWORD: z.string().optional().default(''),

  LOG_LEVEL: z.string().default('info'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const invalidVars = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
  throw new Error(`Invalid environment configuration for variables: ${invalidVars}`);
}

export const env = parsed.data;

export function getMissingEnvReport(): {
  requiredForRuntime: string[];
  optionalIntegrations: string[];
} {
  const requiredForRuntime: string[] = [];
  const optionalIntegrations: string[] = [];

  if (!env.DATABASE_URL) requiredForRuntime.push('DATABASE_URL');
  if (!env.DIRECT_URL) requiredForRuntime.push('DIRECT_URL');
  if (env.NODE_ENV === 'production') {
    if (!process.env.JWT_ACCESS_SECRET) requiredForRuntime.push('JWT_ACCESS_SECRET');
    if (!process.env.JWT_REFRESH_SECRET) requiredForRuntime.push('JWT_REFRESH_SECRET');
    if (!process.env.COOKIE_SECRET) requiredForRuntime.push('COOKIE_SECRET');
    if (!process.env.INTERNAL_SERVICE_TOKEN) requiredForRuntime.push('INTERNAL_SERVICE_TOKEN');
  }

  if (!env.SUPABASE_URL) optionalIntegrations.push('SUPABASE_URL');
  if (!env.SUPABASE_SERVICE_ROLE_KEY) optionalIntegrations.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!env.BREVO_API_KEY) optionalIntegrations.push('BREVO_API_KEY');
  if (!env.RAZORPAY_KEY_ID) optionalIntegrations.push('RAZORPAY_KEY_ID');
  if (!env.RAZORPAY_KEY_SECRET) optionalIntegrations.push('RAZORPAY_KEY_SECRET');
  if (!env.RAZORPAY_WEBHOOK_SECRET) optionalIntegrations.push('RAZORPAY_WEBHOOK_SECRET');
  if (!env.REDIS_URL) optionalIntegrations.push('REDIS_URL');

  return { requiredForRuntime, optionalIntegrations };
}
