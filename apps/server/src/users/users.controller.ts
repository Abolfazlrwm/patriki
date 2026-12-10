import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser, type AuthenticatedUser } from '../auth/auth.guard.js';
import { UsersService } from './users.service.js';

@Controller('users')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** The caller's own profile. Other users' data needs privacy rules that are not designed yet. */
  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser) {
    const profile = await this.users.profile(user.id);
    return {
      id: profile.id,
      kind: profile.kind,
      displayName: profile.profile?.displayName ?? user.displayName,
      createdAt: profile.createdAt.toISOString(),
    };
  }
}
