/**
 * Server configuration from environment variables, validated once at start-up. Invalid or missing
 * values stop the server with a message that names the variable but never echoes its value.
 */
import { isIP } from 'node:net';
import { z } from 'zod';

export const APP_CONFIG = Symbol('APP_CONFIG');

const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

/** `scheme://host[:port]` exactly, so a typo cannot silently widen the CORS allowlist. */
const origin = z.string().refine((value) => {
  if (value === '*' || value === 'null') return false;
  try {
    const url = new URL(value);
    return `${url.protocol}//${url.host}` === value;
  } catch {
    return false;
  }
}, 'must be an origin such as https://example.com (no path, no wildcard)');

const list = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().min(0).max(65_535).default(3317),
    /** PostgreSQL connections per server instance (node-postgres pool). */
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(200).default(20),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\/\S+$/, 'must be a postgresql:// URL'),
    REDIS_URL: z.string().regex(/^rediss?:\/\/\S+$/, 'must be a redis:// or rediss:// URL'),
    TRUSTED_PROXY_IPS: z
      .string()
      .default('')
      .transform(list)
      .pipe(z.array(z.string().refine((ip) => isIP(ip) !== 0, 'must be a proxy IP literal')).max(8)),
    CORS_ORIGINS: z.string().default('').transform(list).pipe(z.array(origin).max(32)),
    AUTH_JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    AUTH_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(3_600),
    AUTH_DEV_GUEST_ENABLED: flag.default(false),
    // Q-11 is not a product default: only enabled explicitly in a non-production environment.
    AUTH_TEST_PASSWORD_MIN: z.coerce.number().int().min(1).max(128).optional(),
    AUTH_VERIFIED_ACCOUNTS_ENABLED: flag.default(false),
    AUTH_LOCAL_TEST_MAILBOX: flag.default(false),
    AUTH_SENDMAIL_PATH: z
      .string()
      .regex(/^\/[A-Za-z0-9/_.-]+$/)
      .optional(),
    AUTH_MAIL_FROM: z.email().max(254).optional(),
    /** Guest sign-ins per client address: burst size, refilled at one per minute. */
    AUTH_GUEST_BURST: z.coerce.number().int().min(1).max(10_000).default(5),
    HTTP_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(100_000).default(120),
  })
  .superRefine((env, context) => {
    if ((env.AUTH_SENDMAIL_PATH === undefined) !== (env.AUTH_MAIL_FROM === undefined)) {
      context.addIssue({
        code: 'custom',
        path: ['AUTH_SENDMAIL_PATH'],
        message: 'set both mail transport settings or neither',
      });
    }
    if (env.AUTH_VERIFIED_ACCOUNTS_ENABLED && env.AUTH_TEST_PASSWORD_MIN !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['AUTH_TEST_PASSWORD_MIN'],
        message: 'choose verified accounts or the legacy sandbox, not both',
      });
    }
    if (env.AUTH_VERIFIED_ACCOUNTS_ENABLED && !env.AUTH_SENDMAIL_PATH && !env.AUTH_LOCAL_TEST_MAILBOX) {
      context.addIssue({
        code: 'custom',
        path: ['AUTH_SENDMAIL_PATH'],
        message: 'verified accounts require a configured mail provider',
      });
    }
    if (env.AUTH_LOCAL_TEST_MAILBOX && (env.NODE_ENV === 'production' || env.AUTH_SENDMAIL_PATH)) {
      context.addIssue({
        code: 'custom',
        path: ['AUTH_LOCAL_TEST_MAILBOX'],
        message: 'test mailbox is non-production only and cannot replace a configured MTA',
      });
    }
    if (env.NODE_ENV === 'production' && env.AUTH_TEST_PASSWORD_MIN !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['AUTH_TEST_PASSWORD_MIN'],
        message: 'account sandbox must not be enabled in production',
      });
    }
    if (env.NODE_ENV === 'production' && env.AUTH_DEV_GUEST_ENABLED) {
      context.addIssue({
        code: 'custom',
        path: ['AUTH_DEV_GUEST_ENABLED'],
        message: 'the development guest sign-in must not be enabled in production',
      });
    }
  });

export interface AppConfig {
  readonly env: 'development' | 'test' | 'production';
  readonly host: string;
  readonly port: number;
  readonly databaseUrl: string;
  readonly databasePoolMax: number;
  readonly redisUrl: string;
  readonly trustedProxyIps: readonly string[];
  readonly corsOrigins: readonly string[];
  readonly httpRateLimitPerMinute: number;
  readonly auth: {
    readonly jwtSecret: string;
    readonly tokenTtlSeconds: number;
    readonly devGuestEnabled: boolean;
    readonly guestBurst: number;
    readonly sandboxMin: number | undefined;
    readonly verifiedAccounts: boolean;
    readonly localMailbox: boolean;
    readonly sendmail: string | undefined;
    readonly mailFrom: string | undefined;
  };
}

export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

export function loadConfig(source: Readonly<Record<string, string | undefined>>): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (issue) => `${issue.path.join('.') || 'environment'}: ${issue.message}`,
    );
    throw new ConfigError(`Invalid server configuration:\n  ${problems.join('\n  ')}`);
  }
  const env = parsed.data;
  return {
    env: env.NODE_ENV,
    host: env.HOST,
    port: env.PORT,
    databaseUrl: env.DATABASE_URL,
    databasePoolMax: env.DATABASE_POOL_MAX,
    redisUrl: env.REDIS_URL,
    trustedProxyIps: env.TRUSTED_PROXY_IPS,
    corsOrigins: env.CORS_ORIGINS,
    httpRateLimitPerMinute: env.HTTP_RATE_LIMIT_PER_MINUTE,
    auth: {
      jwtSecret: env.AUTH_JWT_SECRET,
      tokenTtlSeconds: env.AUTH_TOKEN_TTL_SECONDS,
      devGuestEnabled: env.AUTH_DEV_GUEST_ENABLED,
      guestBurst: env.AUTH_GUEST_BURST,
      sandboxMin: env.AUTH_TEST_PASSWORD_MIN,
      verifiedAccounts: env.AUTH_VERIFIED_ACCOUNTS_ENABLED,
      localMailbox: env.AUTH_LOCAL_TEST_MAILBOX,
      sendmail: env.AUTH_SENDMAIL_PATH,
      mailFrom: env.AUTH_MAIL_FROM,
    },
  };
}
