import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser, type AuthenticatedUser } from '../auth/auth.guard.js';
import { UsersService } from './users.service.js';

import { z } from 'zod';
import { ApiError } from '../common/errors.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ExportService, exportSections } from './export.service.js';

const exportQuery = z
  .object({ section: z.enum(exportSections), after: z.string().max(64).optional() })
  .strict()
  .refine(
    (p) =>
      !p.after ||
      (p.section === 'ratings' ? /^[a-z0-9:-]+$/.test(p.after) : z.uuid().safeParse(p.after).success),
  );

@Controller('users')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly exports: ExportService,
  ) {}
  @Get('me/export')
  @Header('Cache-Control', 'no-store')
  export(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodPipe(exportQuery)) page: z.output<typeof exportQuery>,
  ) {
    if (!user.sessionId) throw new ApiError(403, 'forbidden');
    return this.exports.export(user.id, page.section, page.after);
  }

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
