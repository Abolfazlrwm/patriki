import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { GomokuConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'gomoku';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'gomoku.name',
  descriptionKey: 'gomoku.description',
  rulesKey: 'gomoku.rules',
  category: 'board',
  tags: ['board', 'strategy'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'none',
  modes: { online: true, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: true,
  estimatedMinutes: { min: 5, max: 20 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<GomokuConfig> = {
  schema: configSchema,
  defaults: {},
};
