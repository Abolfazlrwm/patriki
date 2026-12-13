import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common';
import { gameIdSchema } from '@patriki/protocol';
import { z } from 'zod';
import { AuthGuard, CurrentUser, type AuthenticatedUser } from '../../auth/auth.guard.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import { GamesService } from './games.service.js';
import { MatchmakingService } from './matchmaking.service.js';
import { RoomsService } from './rooms.service.js';

import { controls, visibility, type RoomControl } from './room-commands.js';
const createBody = z
  .object({
    gameId: gameIdSchema,
    visibility: visibility.optional(),
    manualStart: z.boolean().optional(),
    spectators: z.boolean().optional(),
  })
  .strict();
const discover = z
  .object({
    gameId: gameIdSchema.optional(),
    after: z.uuid().optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
const joinBody = z.object({ code: z.string().min(1).max(16), spectators: z.boolean().optional() }).strict();

@Controller()
export class RoomsController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly games: GamesService,
    private readonly queue: MatchmakingService,
  ) {}

  @Post('matchmaking')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  enqueue(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodPipe(z.object({ gameId: gameIdSchema, rated: z.boolean() }).strict()))
    body: { gameId: string; rated: boolean },
  ) {
    return this.queue.enter(user, body.gameId, body.rated);
  }
  @Post('matchmaking/poll')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  queued(@CurrentUser() user: AuthenticatedUser) {
    return this.queue.status(user);
  }
  @Post('matchmaking/cancel')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  cancel(@CurrentUser() user: AuthenticatedUser) {
    return this.queue.cancel(user);
  }

  /** Games that can be played online right now. Public: it contains no personal data. */
  @Get('games')
  async list() {
    return { games: await this.games.list() };
  }

  @Post('rooms')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodPipe(createBody)) body: z.output<typeof createBody>,
  ) {
    return this.rooms.create(user, body.gameId, body.visibility, body.manualStart, body.spectators);
  }

  @Post('rooms/join')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  join(@CurrentUser() user: AuthenticatedUser, @Body(new ZodPipe(joinBody)) body: z.output<typeof joinBody>) {
    return this.rooms.join(user, body.code, body.spectators);
  }

  /** Leave a room; leaving a running game forfeits it (the server resigns for the leaver). */
  @Post('rooms/:roomId/leave')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  leave(@CurrentUser() user: AuthenticatedUser, @Param('roomId', new ZodPipe(z.uuid())) roomId: string) {
    return this.rooms.leave(user, roomId);
  }

  @Get('rooms')
  @UseGuards(AuthGuard)
  discover(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodPipe(discover)) page: z.output<typeof discover>,
  ) {
    return this.rooms.discover(user.id, page);
  }
  @Get('rooms/watchable')
  @UseGuards(AuthGuard)
  watchable(@CurrentUser() user: AuthenticatedUser) {
    return this.rooms.watchable(user);
  }
  @Get('rooms/:roomId/watch')
  @UseGuards(AuthGuard)
  watch(@CurrentUser() user: AuthenticatedUser, @Param('roomId', new ZodPipe(z.uuid())) roomId: string) {
    return this.rooms.watch(user, roomId);
  }
  @Get('rooms/mine')
  @UseGuards(AuthGuard)
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.rooms.mine(user.id);
  }
  @Post('rooms/:roomId/control')
  @UseGuards(AuthGuard)
  @HttpCode(204)
  control(
    @CurrentUser() user: AuthenticatedUser,
    @Param('roomId', new ZodPipe(z.uuid())) roomId: string,
    @Body(new ZodPipe(controls)) cmd: RoomControl,
  ) {
    return this.rooms.control(user, roomId, cmd);
  }
  @Get('rooms/:roomId')
  @UseGuards(AuthGuard)
  view(@CurrentUser() user: AuthenticatedUser, @Param('roomId', new ZodPipe(z.uuid())) roomId: string) {
    return this.rooms.view(user, roomId);
  }
}
