import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { MancalaConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'mancala';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'mancala.name',
  descriptionKey: 'mancala.description',
  rulesKey: 'mancala.rules',
  category: 'board',
  tags: ['board', 'strategy', 'classic'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'none',
  modes: { online: false, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 5, max: 10 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<MancalaConfig> = {
  schema: configSchema,
  defaults: {},
};
