import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { CheckersConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'checkers';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'checkers.name',
  descriptionKey: 'checkers.description',
  rulesKey: 'checkers.rules',
  category: 'board',
  tags: ['board', 'strategy', 'classic'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'none',
  modes: { online: true, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: true,
  estimatedMinutes: { min: 10, max: 30 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<CheckersConfig> = {
  schema: configSchema,
  defaults: {},
};
