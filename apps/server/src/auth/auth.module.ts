import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { TokenService } from './token.service.js';

import { AccountsController, AccountRequestGuard } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';
import { AccountLimits } from './account-limits.js';
import { ResetMailer } from './reset-mailer.js';
import { SessionEvents } from './session-events.js';

@Module({
  imports: [UsersModule],
  controllers: [AuthController, AccountsController],
  providers: [
    TokenService,
    AuthGuard,
    AccountsService,
    AccountLimits,
    ResetMailer,
    SessionEvents,
    AccountRequestGuard,
  ],
  exports: [TokenService, AuthGuard, AccountLimits, UsersModule, SessionEvents],
})
export class AuthModule {}
