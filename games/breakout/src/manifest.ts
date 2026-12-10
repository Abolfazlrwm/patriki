import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { BreakoutConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'breakout';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'breakout.name',
  descriptionKey: 'breakout.description',
  rulesKey: 'breakout.rules',
  category: 'arcade',
  tags: ['arcade', 'casual'],
  players: { min: 1, max: 1 },
  tempo: 'real-time',
  supportsAsync: false,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'none',
  modes: { online: false, lan: false, offlineAI: false, localMultiplayer: false },
  rankable: false,
  estimatedMinutes: { min: 3, max: 12 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<BreakoutConfig> = {
  schema: configSchema,
  defaults: {},
};
