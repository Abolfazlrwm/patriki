import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import { TokenBucket } from '@patriki/net/authority';
import { displayNameSchema } from '@patriki/protocol';
import { z } from 'zod';
import { clientAddress } from '../common/client-address.js';
import { ApiError } from '../common/errors.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { AuditService } from '../database/audit.service.js';
import { UsersService } from '../users/users.service.js';
import { TokenService } from './token.service.js';

const guestBody = z.object({ displayName: displayNameSchema }).strict();
type GuestBody = z.output<typeof guestBody>;

/** Remembered client addresses for the guest limiter; the oldest are dropped first. */
const MAX_TRACKED_ADDRESSES = 10_000;

/**
 * Development-only guest sign-in (decision P1-05). It is rejected with 404 unless
 * AUTH_DEV_GUEST_ENABLED=true, and configuration refuses that flag in production.
 */
@Controller('auth')
export class AuthController {
  readonly #buckets = new Map<string, TokenBucket>();

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly users: UsersService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
  ) {}

  @Post('guest')
  @HttpCode(HttpStatus.CREATED)
  async guest(@Body(new ZodPipe(guestBody)) body: GuestBody, @Req() request: { ip?: string }) {
    if (!this.config.auth.devGuestEnabled) throw new ApiError(HttpStatus.NOT_FOUND, 'not-found');
    if (!this.#allow(clientAddress(request)))
      throw new ApiError(HttpStatus.TOO_MANY_REQUESTS, 'rate-limited');
    const user = await this.users.createGuest(body.displayName);
    const { token, expiresAt } = await this.tokens.issue(user.id);
    await this.audit.record({
      action: 'auth.guest.issued',
      actorUserId: user.id,
      targetType: 'user',
      targetId: user.id,
    });
    return { userId: user.id, displayName: user.displayName, token, expiresAt };
  }

  #allow(address: string): boolean {
    let bucket = this.#buckets.get(address);
    if (!bucket) {
      if (this.#buckets.size >= MAX_TRACKED_ADDRESSES) {
        const oldest = this.#buckets.keys().next();
        if (!oldest.done) this.#buckets.delete(oldest.value);
      }
      bucket = new TokenBucket(this.config.auth.guestBurst, 1 / 60, Date.now());
      this.#buckets.set(address, bucket);
    }
    return bucket.take(Date.now());
  }
}
