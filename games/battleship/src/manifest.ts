import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { BattleshipConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'battleship';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'battleship.name',
  descriptionKey: 'battleship.description',
  rulesKey: 'battleship.rules',
  category: 'board',
  tags: ['classic', 'strategy', 'party'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: true,
  randomness: 'seeded',
  modes: { online: true, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: true,
  estimatedMinutes: { min: 10, max: 25 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<BattleshipConfig> = {
  schema: configSchema,
  defaults: {},
};
