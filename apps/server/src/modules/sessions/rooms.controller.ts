import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { gameIdSchema } from '@patriki/protocol';
import { z } from 'zod';
import { AuthGuard, CurrentUser, type AuthenticatedUser } from '../../auth/auth.guard.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import { GamesService } from './games.service.js';
import { RoomsService } from './rooms.service.js';

const createBody = z.object({ gameId: gameIdSchema }).strict();
const joinBody = z.object({ code: z.string().min(1).max(16) }).strict();

@Controller()
export class RoomsController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly games: GamesService,
  ) {}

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
    return this.rooms.create(user, body.gameId);
  }

  @Post('rooms/join')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  join(@CurrentUser() user: AuthenticatedUser, @Body(new ZodPipe(joinBody)) body: z.output<typeof joinBody>) {
    return this.rooms.join(user, body.code);
  }

  /** Leave a room; leaving a running game forfeits it (the server resigns for the leaver). */
  @Post('rooms/:roomId/leave')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  leave(@CurrentUser() user: AuthenticatedUser, @Param('roomId', new ZodPipe(z.uuid())) roomId: string) {
    return this.rooms.leave(user, roomId);
  }

  @Get('rooms/:roomId')
  @UseGuards(AuthGuard)
  view(@CurrentUser() user: AuthenticatedUser, @Param('roomId', new ZodPipe(z.uuid())) roomId: string) {
    return this.rooms.view(user, roomId);
  }
}
