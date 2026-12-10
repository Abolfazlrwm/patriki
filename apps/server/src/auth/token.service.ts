import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import { APP_CONFIG, type AppConfig } from '../config/config.js';

const ISSUER = 'patriki';
const AUDIENCE = 'patriki-api';
const MAX_TOKEN_LENGTH = 2048;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class InvalidTokenError extends Error {
  override readonly name = 'InvalidTokenError';
}

/**
 * Short-lived HS256 access tokens. Phase 1 issues them only through the development guest sign-in
 * (decision P1-05); refresh tokens arrive with the real login method (Q-06).
 */
@Injectable()
export class TokenService {
  readonly #key: Uint8Array;
  readonly #ttlSeconds: number;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.#key = new TextEncoder().encode(config.auth.jwtSecret);
    this.#ttlSeconds = config.auth.tokenTtlSeconds;
  }

  async issue(userId: string): Promise<{ readonly token: string; readonly expiresAt: number }> {
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresAt = issuedAt + this.#ttlSeconds;
    const token = await new SignJWT({ kind: 'guest' })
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
      return payload.sub;
    } catch (error) {
      if (error instanceof InvalidTokenError) throw error;
      throw new InvalidTokenError(error instanceof Error ? error.name : 'Invalid token');
    }
  }
}
