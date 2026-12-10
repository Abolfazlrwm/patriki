import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { LudoConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'ludo';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'ludo.name',
  descriptionKey: 'ludo.description',
  rulesKey: 'ludo.rules',
  category: 'board',
  tags: ['board', 'party', 'casual'],
  players: { min: 2, max: 4 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 15, max: 40 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<LudoConfig> = {
  schema: configSchema,
  defaults: {},
};
