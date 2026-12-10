import { HttpStatus, Injectable } from '@nestjs/common';
import type { AnyGameDefinition } from '@patriki/game-sdk';
import { ApiError } from '../../common/errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { serverGames } from './registry.generated.js';

/** Online catalog: a game is playable online when its engine is registered AND its row is enabled. */
@Injectable()
export class GamesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const rows = await this.prisma.game.findMany({ where: { enabled: true }, orderBy: { id: 'asc' } });
    return rows.flatMap((row) => {
      const definition = serverGames.get(row.id);
      if (!definition?.metadata.modes.online) return [];
      const { metadata } = definition;
      return [
        {
          id: row.id,
          engineVersion: metadata.engineVersion,
          minClientVersion: row.minClientVersion,
          players: metadata.players,
          rankable: metadata.rankable,
        },
      ];
    });
  }

  /** The engine for an online game, or a 404 when it is unknown or disabled. */
  async playable(gameId: string): Promise<AnyGameDefinition> {
    const definition = serverGames.get(gameId);
    const row = definition ? await this.prisma.game.findUnique({ where: { id: gameId } }) : null;
    if (!definition || !row?.enabled || !definition.metadata.modes.online) {
      throw new ApiError(HttpStatus.NOT_FOUND, 'game.not-found');
    }
    return definition;
  }

  definition(gameId: string): AnyGameDefinition | undefined {
    return serverGames.get(gameId);
  }
}
