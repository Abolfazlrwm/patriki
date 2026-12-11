import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import { APP_CONFIG, type AppConfig } from '../config/config.js';

import { PrismaService } from '../database/prisma.service.js';

const ISSUER = 'patriki';
const AUDIENCE = 'patriki-api';
const MAX_TOKEN_LENGTH = 2048;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class InvalidTokenError extends Error {
  override readonly name = 'InvalidTokenError';
}

/** Guest JWTs remain development-only. Registered JWTs require a live database session. */
@Injectable()
export class TokenService {
  readonly #key: Uint8Array;
  readonly #ttlSeconds: number;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly db: PrismaService,
  ) {
    this.#key = new TextEncoder().encode(config.auth.jwtSecret);
    this.#ttlSeconds = config.auth.tokenTtlSeconds;
  }

  async issue(
    userId: string,
    sessionId?: string,
  ): Promise<{ readonly token: string; readonly expiresAt: number }> {
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresAt = issuedAt + (sessionId ? Math.min(this.#ttlSeconds, 900) : this.#ttlSeconds);
    const token = await new SignJWT(sessionId ? { kind: 'account', sid: sessionId } : { kind: 'guest' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt(issuedAt)
      .setExpirationTime(expiresAt)
      .setJti(randomUUID())
      .sign(this.#key);
    return { token, expiresAt: expiresAt * 1000 };
  }

  /** Returns the user id, or throws InvalidTokenError for anything malformed, expired or forged. */
  async verify(token: string): Promise<string> {
    return (await this.inspect(token)).userId;
  }

  async inspect(token: string): Promise<{ userId: string; sessionId?: string; expiresAt: number }> {
    if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) throw new InvalidTokenError('Malformed token');
    try {
      const { payload } = await jwtVerify(token, this.#key, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: ['HS256'],
        clockTolerance: 5,
        requiredClaims: ['sub', 'exp', 'iat'],
      });
      if (typeof payload.sub !== 'string' || !UUID_PATTERN.test(payload.sub))
        throw new InvalidTokenError('Bad subject');
      if (typeof payload.exp !== 'number') throw new InvalidTokenError('Bad expiry');
      if (payload['kind'] === 'guest' && this.config.auth.devGuestEnabled)
        return { userId: payload.sub, expiresAt: payload.exp * 1000 };
      const sid = payload['sid'];
      if (
        (!this.config.auth.verifiedAccounts && this.config.auth.sandboxMin === undefined) ||
        payload['kind'] !== 'account' ||
        typeof sid !== 'string' ||
        !UUID_PATTERN.test(sid)
      )
        throw new InvalidTokenError('Invalid account session');
      if (
        !(await this.db.authSession.findFirst({
          where: {
            id: sid,
            userId: payload.sub,
            revokedAt: null,
            expiresAt: { gt: new Date() },
            user: {
              status: 'active',
              deletedAt: null,
              ...(this.config.auth.verifiedAccounts
                ? { credential: { emailVerifiedAt: { not: null } } }
                : {}),
            },
          },
          select: { id: true },
        }))
      )
        throw new InvalidTokenError('Inactive account session');
      return { userId: payload.sub, sessionId: sid, expiresAt: payload.exp * 1000 };
    } catch (error) {
      if (error instanceof InvalidTokenError) throw error;
      throw new InvalidTokenError(error instanceof Error ? error.name : 'Invalid token');
    }
  }
}
