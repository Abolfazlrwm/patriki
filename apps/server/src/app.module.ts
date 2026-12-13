import { Module, type DynamicModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import type { AppConfig } from './config/config.js';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { ChatController } from './modules/chat/chat.controller.js';
import { ChatService } from './modules/chat/chat.service.js';
import { LeaderboardsModule } from './modules/leaderboards/leaderboards.module.js';
import { SessionsModule } from './modules/sessions/sessions.module.js';
import { RedisModule } from './redis/redis.module.js';
import { SocialController } from './modules/social/social.controller.js';
import { SocialService } from './modules/social/social.service.js';
import { ExportService } from './users/export.service.js';
import { UsersController } from './users/users.controller.js';

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(config),
        // Per-address HTTP limit (in memory: one server instance in Phase 1).
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: config.httpRateLimitPerMinute }]),
        DatabaseModule,
        RedisModule,
        AuthModule,
        SessionsModule,
        LeaderboardsModule,
      ],
      controllers: [HealthController, UsersController, SocialController, ChatController],
      providers: [
        ExportService,
        SocialService,
        ChatService,
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    };
  }
}
