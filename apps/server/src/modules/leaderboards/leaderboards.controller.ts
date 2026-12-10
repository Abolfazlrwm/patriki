import { Controller, Get, Param } from '@nestjs/common';
import { gameIdSchema } from '@patriki/protocol';
import { ZodPipe } from '../../common/zod.pipe.js';
import { PrismaService } from '../../database/prisma.service.js';

/** Players need enough rated games and a settled deviation to be listed (DATABASE_SCHEMA §3.5; thresholds to be tuned). */
const MIN_GAMES = 10;
const MAX_RD = 110;
const PAGE_SIZE = 50;

/**
 * Public leaderboard per rating pool. Ratings are written only from verified, rated online results;
 * Phase 1 has no rated queue yet, so the lists are empty until that workflow exists.
 */
@Controller('leaderboards')
export class LeaderboardsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(':pool')
  async top(@Param('pool', new ZodPipe(gameIdSchema)) pool: string) {
    const rows = await this.prisma.rating.findMany({
      where: { pool, gamesPlayed: { gte: MIN_GAMES }, rd: { lt: MAX_RD }, user: { status: 'active' } },
      orderBy: { rating: 'desc' },
      take: PAGE_SIZE,
      select: {
        rating: true,
        rd: true,
        gamesPlayed: true,
        user: { select: { profile: { select: { displayName: true } } } },
      },
    });
    return {
      pool,
      entries: rows.map((row, index) => ({
        rank: index + 1,
        displayName: row.user.profile?.displayName ?? '',
        rating: Math.round(row.rating),
        rd: Math.round(row.rd),
        gamesPlayed: row.gamesPlayed,
      })),
    };
  }
}
