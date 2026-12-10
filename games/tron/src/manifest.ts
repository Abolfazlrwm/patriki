import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { TronConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'tron';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'tron.name',
  descriptionKey: 'tron.description',
  rulesKey: 'tron.rules',
  category: 'arcade',
  tags: ['arcade', 'party'],
  players: { min: 2, max: 2 },
  tempo: 'real-time',
  supportsAsync: false,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 1, max: 8 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<TronConfig> = {
  schema: configSchema,
  defaults: { rounds: 3 },
  presets: { quick: { rounds: 1 }, standard: { rounds: 3 }, long: { rounds: 5 } },
};
