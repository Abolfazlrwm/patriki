import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { BackgammonConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'backgammon';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'backgammon.name',
  descriptionKey: 'backgammon.description',
  rulesKey: 'backgammon.rules',
  category: 'board',
  tags: ['board', 'strategy', 'classic'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 10, max: 30 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<BackgammonConfig> = {
  schema: configSchema,
  defaults: {},
};
