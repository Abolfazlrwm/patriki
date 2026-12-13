import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard, CurrentUser, type AuthenticatedUser } from '../../auth/auth.guard.js';
import { AccountLimits } from '../../auth/account-limits.js';
import { ApiError } from '../../common/errors.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import { ChatService } from './chat.service.js';

/** Chat text: NFC-normalized, 1–480 characters, no control or direction-changing characters. */
const chatText = z
  .string()
  .normalize()
  .trim()
  .min(1)
  .max(480)
  .refine((text) => !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(text));
const directSend = z.object({ peer: z.uuid(), body: chatText }).strict();
const roomSend = z.object({ body: chatText }).strict();
const cursor = z.object({ before: z.uuid().optional() }).strict();
/** Direct messages belong to registered accounts; room chat is open to every signed-in member. */
const idOf = (user: AuthenticatedUser) => {
  if (!user.sessionId) throw new ApiError(403, 'forbidden');
  return user.id;
};

@Controller('chat')
@UseGuards(AuthGuard)
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly limits: AccountLimits,
  ) {}

  @Post('direct')
  @HttpCode(201)
  async send(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodPipe(directSend)) body: z.output<typeof directSend>,
  ) {
    const actor = idOf(user);
    await this.limits.take('chat:direct', actor, 30, 60);
    return this.chat.sendDirect(actor, body.peer, body.body);
  }

  @Get('direct/:peer')
  history(
    @CurrentUser() user: AuthenticatedUser,
    @Param('peer', new ZodPipe(z.uuid())) peer: string,
    @Query(new ZodPipe(cursor)) params: z.output<typeof cursor>,
  ) {
    return this.chat.directHistory(idOf(user), peer, params.before);
  }

  @Post('direct/:peer/read')
  @HttpCode(204)
  read(@CurrentUser() user: AuthenticatedUser, @Param('peer', new ZodPipe(z.uuid())) peer: string) {
    return this.chat.readDirect(idOf(user), peer);
  }

  @Get('conversations')
  conversations(@CurrentUser() user: AuthenticatedUser) {
    return this.chat.conversations(idOf(user));
  }

  @Post('room/:roomId')
  @HttpCode(201)
  async room(
    @CurrentUser() user: AuthenticatedUser,
    @Param('roomId', new ZodPipe(z.uuid())) roomId: string,
    @Body(new ZodPipe(roomSend)) body: z.output<typeof roomSend>,
  ) {
    await this.limits.take('chat:room', user.id, 60, 60);
    return this.chat.sendRoom(user.id, roomId, body.body);
  }

  @Get('room/:roomId')
  roomHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('roomId', new ZodPipe(z.uuid())) roomId: string,
    @Query(new ZodPipe(cursor)) params: z.output<typeof cursor>,
  ) {
    return this.chat.roomHistory(user.id, roomId, params.before);
  }
}
