import { Module } from '@nestjs/common';
import { LeaderboardsController } from './leaderboards.controller.js';

@Module({ controllers: [LeaderboardsController] })
export class LeaderboardsModule {}
