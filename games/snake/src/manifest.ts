import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { SnakeConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'snake';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'snake.name',
  descriptionKey: 'snake.description',
  rulesKey: 'snake.rules',
  category: 'arcade',
  tags: ['arcade', 'casual', 'party'],
  players: { min: 1, max: 2 },
  tempo: 'real-time',
  supportsAsync: false,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 2, max: 10 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<SnakeConfig> = {
  schema: configSchema,
  defaults: {},
};
