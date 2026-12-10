import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { CrazyEightsConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'crazy-eights';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'crazy-eights.name',
  descriptionKey: 'crazy-eights.description',
  rulesKey: 'crazy-eights.rules',
  category: 'card',
  tags: ['cards', 'party', 'casual', 'classic'],
  players: { min: 2, max: 4 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: true,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 5, max: 15 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<CrazyEightsConfig> = {
  schema: configSchema,
  defaults: {},
};
