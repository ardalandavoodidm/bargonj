import { randomBytes } from 'node:crypto';
import { z } from 'zod';

export type NodeEnv = 'development' | 'staging' | 'production' | 'test';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    API_PREFIX: z.string().min(1).default('api/v1'),
    CORS_ALLOWED_ORIGINS: z
      .string()
      .default('http://localhost:3000,http://127.0.0.1:3000'),
    DATABASE_URL: z.string().min(1).optional(),
    REDIS_URL: z.string().min(1).optional(),
    REDIS_KEY_PREFIX: z.string().min(1).default('bargonj'),
    JWT_SECRET: z.string().min(32).optional(),
    JWT_ISSUER: z.string().min(1).default('bargonj-api'),
    JWT_AUDIENCE: z.string().min(1).default('bargonj-web'),
    AUTH_ENCRYPTION_KEY: z.string().min(32).optional(),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    MAX_FAILED_LOGIN_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
    LOGIN_LOCKOUT_MINUTES: z.coerce.number().int().min(5).max(120).default(15),
    ALLOWED_EMAIL_DOMAINS: z.string().default(''),
    REQUIRE_ADMIN_2FA: z.enum(['true', 'false']).optional(),
    SUPER_ADMIN_BOOTSTRAP_TOKEN: z.string().min(24).optional(),
    ENABLE_SWAGGER: z
      .enum(['true', 'false'])
      .optional(),
    THROTTLE_TTL_SECONDS: z.coerce.number().int().positive().default(60),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),
    TRUST_PROXY: z.enum(['true', 'false']).default('false'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    ALLOW_INSECURE_DEV_SEED: z.enum(['true', 'false']).default('false'),
    STORAGE_DRIVER: z.enum(['local_vps', 's3_compatible']).default('local_vps'),
    STORAGE_ROOT_DIR: z.string().min(1).default('./storage'),
    STORAGE_SIGNING_SECRET: z.string().min(32).optional(),
    STORAGE_MAX_IMAGE_MB: z.coerce.number().int().min(1).max(25).default(8),
    STORAGE_MAX_VIDEO_MB: z.coerce.number().int().min(1).max(500).default(150),
    STORAGE_MAX_DOC_MB: z.coerce.number().int().min(1).max(50).default(15),
    S3_ENDPOINT: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    REAL_REWARDS_ENABLED: z.enum(['true', 'false']).default('false'),
    GAME_SESSION_MAX_MINUTES: z.coerce.number().int().min(5).max(180).default(45),
    ENABLE_SCHEDULED_JOBS: z.enum(['true', 'false']).default('true'),
    INTERNAL_SMS_WEBHOOK_URL: z.string().optional(),
    INTERNAL_SMS_API_KEY: z.string().optional(),
    INTERNAL_EMAIL_WEBHOOK_URL: z.string().optional(),
    INTERNAL_EMAIL_API_KEY: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    const isStrict = values.NODE_ENV === 'staging' || values.NODE_ENV === 'production';

    if (isStrict) {
      if (!values.DATABASE_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL is required in staging and production.',
        });
      }
      if (!values.REDIS_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['REDIS_URL'],
          message: 'REDIS_URL is required in staging and production.',
        });
      }
      if (!values.JWT_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET (min 32 chars) is required in staging and production.',
        });
      }
      if (!values.AUTH_ENCRYPTION_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['AUTH_ENCRYPTION_KEY'],
          message: 'AUTH_ENCRYPTION_KEY (min 32 chars) is required in staging and production.',
        });
      }
      if (values.CORS_ALLOWED_ORIGINS.split(',').some((o) => o.trim() === '*')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ALLOWED_ORIGINS'],
          message: 'Wildcard CORS origin (*) is forbidden in staging and production.',
        });
      }
      if (!values.STORAGE_SIGNING_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STORAGE_SIGNING_SECRET'],
          message: 'STORAGE_SIGNING_SECRET (min 32 chars) is required in staging and production.',
        });
      }
      if (
        values.STORAGE_DRIVER === 's3_compatible' &&
        (!values.S3_ENDPOINT || !values.S3_BUCKET || !values.S3_ACCESS_KEY_ID || !values.S3_SECRET_ACCESS_KEY)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STORAGE_DRIVER'],
          message: 'S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY are required for s3_compatible storage.',
        });
      }
    }
  });

export interface ValidatedEnv {
  NODE_ENV: NodeEnv;
  PORT: number;
  API_PREFIX: string;
  CORS_ALLOWED_ORIGINS: string[];
  DATABASE_URL: string;
  REDIS_URL: string;
  REDIS_KEY_PREFIX: string;
  JWT_SECRET: string;
  JWT_ISSUER: string;
  JWT_AUDIENCE: string;
  AUTH_ENCRYPTION_KEY: string;
  ACCESS_TOKEN_TTL_SECONDS: number;
  REFRESH_TOKEN_TTL_DAYS: number;
  MAX_FAILED_LOGIN_ATTEMPTS: number;
  LOGIN_LOCKOUT_MINUTES: number;
  ALLOWED_EMAIL_DOMAINS: string[];
  REQUIRE_ADMIN_2FA: boolean;
  SUPER_ADMIN_BOOTSTRAP_TOKEN?: string;
  ENABLE_SWAGGER: boolean;
  THROTTLE_TTL_SECONDS: number;
  THROTTLE_LIMIT: number;
  TRUST_PROXY: boolean;
  LOG_LEVEL: 'debug' | 'info' | 'warn' | 'error';
  ALLOW_INSECURE_DEV_SEED: boolean;
  STORAGE_DRIVER: 'local_vps' | 's3_compatible';
  STORAGE_ROOT_DIR: string;
  STORAGE_SIGNING_SECRET: string;
  STORAGE_MAX_IMAGE_MB: number;
  STORAGE_MAX_VIDEO_MB: number;
  STORAGE_MAX_DOC_MB: number;
  S3_ENDPOINT?: string;
  S3_REGION?: string;
  S3_BUCKET?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  REAL_REWARDS_ENABLED: boolean;
  GAME_SESSION_MAX_MINUTES: number;
  ENABLE_SCHEDULED_JOBS: boolean;
  INTERNAL_SMS_WEBHOOK_URL?: string;
  INTERNAL_SMS_API_KEY?: string;
  INTERNAL_EMAIL_WEBHOOK_URL?: string;
  INTERNAL_EMAIL_API_KEY?: string;
}

// Ephemeral CSPRNG secrets generated per process strictly for local dev/test when omitted.
const ephemeralDevJwtSecret = randomBytes(48).toString('base64url');
const ephemeralDevEncKey = randomBytes(48).toString('base64url');
const ephemeralDevStorageSecret = randomBytes(48).toString('base64url');

export function validateEnv(raw: Record<string, unknown>): ValidatedEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid backend environment configuration: ${details}`);
  }

  const data = parsed.data;
  const corsOrigins = data.CORS_ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  const allowedDomains = data.ALLOWED_EMAIL_DOMAINS.split(',')
    .map((domain) => domain.trim().toLowerCase())
    .filter((domain) => domain.length > 0);

  const enableSwagger =
    data.ENABLE_SWAGGER !== undefined
      ? data.ENABLE_SWAGGER === 'true'
      : data.NODE_ENV !== 'production';
  const requireAdmin2Fa =
    data.REQUIRE_ADMIN_2FA !== undefined
      ? data.REQUIRE_ADMIN_2FA === 'true'
      : data.NODE_ENV === 'production';

  return {
    NODE_ENV: data.NODE_ENV,
    PORT: data.PORT,
    API_PREFIX: data.API_PREFIX.replace(/^\/+|\/+$/g, ''),
    CORS_ALLOWED_ORIGINS: corsOrigins,
    DATABASE_URL: data.DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:5432/bargonj_dev',
    REDIS_URL: data.REDIS_URL ?? 'redis://127.0.0.1:6379/0',
    REDIS_KEY_PREFIX: data.REDIS_KEY_PREFIX,
    JWT_SECRET: data.JWT_SECRET ?? ephemeralDevJwtSecret,
    JWT_ISSUER: data.JWT_ISSUER,
    JWT_AUDIENCE: data.JWT_AUDIENCE,
    AUTH_ENCRYPTION_KEY: data.AUTH_ENCRYPTION_KEY ?? ephemeralDevEncKey,
    ACCESS_TOKEN_TTL_SECONDS: data.ACCESS_TOKEN_TTL_SECONDS,
    REFRESH_TOKEN_TTL_DAYS: data.REFRESH_TOKEN_TTL_DAYS,
    MAX_FAILED_LOGIN_ATTEMPTS: data.MAX_FAILED_LOGIN_ATTEMPTS,
    LOGIN_LOCKOUT_MINUTES: data.LOGIN_LOCKOUT_MINUTES,
    ALLOWED_EMAIL_DOMAINS: allowedDomains,
    REQUIRE_ADMIN_2FA: requireAdmin2Fa,
    SUPER_ADMIN_BOOTSTRAP_TOKEN: data.SUPER_ADMIN_BOOTSTRAP_TOKEN,
    ENABLE_SWAGGER: enableSwagger,
    THROTTLE_TTL_SECONDS: data.THROTTLE_TTL_SECONDS,
    THROTTLE_LIMIT: data.THROTTLE_LIMIT,
    TRUST_PROXY: data.TRUST_PROXY === 'true',
    LOG_LEVEL: data.LOG_LEVEL,
    ALLOW_INSECURE_DEV_SEED: data.ALLOW_INSECURE_DEV_SEED === 'true',
    STORAGE_DRIVER: data.STORAGE_DRIVER,
    STORAGE_ROOT_DIR: data.STORAGE_ROOT_DIR,
    STORAGE_SIGNING_SECRET: data.STORAGE_SIGNING_SECRET ?? ephemeralDevStorageSecret,
    STORAGE_MAX_IMAGE_MB: data.STORAGE_MAX_IMAGE_MB,
    STORAGE_MAX_VIDEO_MB: data.STORAGE_MAX_VIDEO_MB,
    STORAGE_MAX_DOC_MB: data.STORAGE_MAX_DOC_MB,
    S3_ENDPOINT: data.S3_ENDPOINT,
    S3_REGION: data.S3_REGION,
    S3_BUCKET: data.S3_BUCKET,
    S3_ACCESS_KEY_ID: data.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: data.S3_SECRET_ACCESS_KEY,
    REAL_REWARDS_ENABLED: data.REAL_REWARDS_ENABLED === 'true',
    GAME_SESSION_MAX_MINUTES: data.GAME_SESSION_MAX_MINUTES,
    ENABLE_SCHEDULED_JOBS: data.ENABLE_SCHEDULED_JOBS === 'true',
    INTERNAL_SMS_WEBHOOK_URL: data.INTERNAL_SMS_WEBHOOK_URL,
    INTERNAL_SMS_API_KEY: data.INTERNAL_SMS_API_KEY,
    INTERNAL_EMAIL_WEBHOOK_URL: data.INTERNAL_EMAIL_WEBHOOK_URL,
    INTERNAL_EMAIL_API_KEY: data.INTERNAL_EMAIL_API_KEY,
  };
}
