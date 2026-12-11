import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { displayNameSchema, gameIdSchema } from '@patriki/protocol';
import { z } from 'zod';
import { AuthGuard, CurrentUser, type AuthenticatedUser } from '../../auth/auth.guard.js';
import { AccountLimits } from '../../auth/account-limits.js';
import { ApiError } from '../../common/errors.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import { SocialService } from './social.service.js';

const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9_]{2,23}$/);
const settings = z
  .object({
    username,
    displayName: displayNameSchema,
    avatar: z.enum(['sun', 'moon', 'leaf', 'star']),
    bio: z
      .string()
      .normalize()
      .trim()
      .max(160)
      .refine((s) => !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(s)),
    favorites: z.array(gameIdSchema).max(30),
    discoverable: z.boolean(),
    sharePresence: z.boolean(),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0);
const command = z
  .object({
    peer: z.uuid(),
    action: z.enum(['request', 'accept', 'reject', 'cancel', 'remove', 'block', 'unblock']),
  })
  .strict();
const page = z.object({ before: z.uuid().optional() }).strict();
const idOf = (user: AuthenticatedUser) => {
  if (!user.sessionId) throw new ApiError(403, 'forbidden');
  return user.id;
};

@Controller('social')
@UseGuards(AuthGuard)
export class SocialController {
  constructor(
    private readonly social: SocialService,
    private readonly limits: AccountLimits,
  ) {}
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.social.dashboard(idOf(user));
  }
  @Post('me')
  @HttpCode(200)
  save(@CurrentUser() user: AuthenticatedUser, @Body(new ZodPipe(settings)) body: z.output<typeof settings>) {
    return this.social.save(idOf(user), body);
  }
  @Get('profiles/:username')
  find(@CurrentUser() user: AuthenticatedUser, @Param('username', new ZodPipe(username)) handle: string) {
    return this.social.find(idOf(user), handle);
  }
  @Get('friends')
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.social.connections(idOf(user));
  }
  @Post('friends')
  @HttpCode(204)
  async change(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodPipe(command)) body: z.output<typeof command>,
  ) {
    const actor = idOf(user);
    await this.limits.take('social:change', actor, 45, 600);
    return this.social.change(actor, body.peer, body.action);
  }
  @Post('heartbeat')
  @HttpCode(204)
  heartbeat(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodPipe(z.object({}).strict())) _body: Record<string, never>,
  ) {
    if (!user.sessionId) throw new ApiError(403, 'forbidden');
    return this.social.heartbeat(user.id, user.sessionId);
  }
  @Get('notifications')
  notices(@CurrentUser() user: AuthenticatedUser, @Query(new ZodPipe(page)) params: z.output<typeof page>) {
    return this.social.notices(idOf(user), params.before);
  }
  @Post('notifications/:id/read')
  @HttpCode(204)
  read(@CurrentUser() user: AuthenticatedUser, @Param('id', new ZodPipe(z.uuid())) id: string) {
    return this.social.readNotice(idOf(user), id);
  }
}
