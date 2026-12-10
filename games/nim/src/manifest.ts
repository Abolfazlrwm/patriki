import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { NimConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'nim';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'nim.name',
  descriptionKey: 'nim.description',
  rulesKey: 'nim.rules',
  category: 'puzzle',
  tags: ['strategy', 'classic', 'casual'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'none',
  modes: { online: false, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 1, max: 5 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<NimConfig> = {
  schema: configSchema,
  defaults: { piles: [3, 4, 5] },
  presets: {
    classic: { piles: [3, 4, 5] },
    marienbad: { piles: [1, 3, 5, 7] },
    large: { piles: [2, 4, 6, 8, 10] },
  },
};
