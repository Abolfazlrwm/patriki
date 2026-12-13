import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module.js';
import { AuthorityService } from './authority.service.js';
import { GamesService } from './games.service.js';
import { PlayGateway } from './play.gateway.js';
import { MatchmakingService } from './matchmaking.service.js';
import { RoomsController } from './rooms.controller.js';
import { RoomsService } from './rooms.service.js';
import { SessionFanout } from './session-fanout.js';
import { SessionStore } from './session-store.js';

@Module({
  imports: [AuthModule],
  controllers: [RoomsController],
  providers: [
    SessionFanout,
    MatchmakingService,
    GamesService,
    RoomsService,
    SessionStore,
    AuthorityService,
    PlayGateway,
  ],
  exports: [GamesService, AuthorityService],
})
export class SessionsModule {}
