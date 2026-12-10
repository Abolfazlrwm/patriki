import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { HeartsConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'hearts';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'hearts.name',
  descriptionKey: 'hearts.description',
  rulesKey: 'hearts.rules',
  category: 'card',
  tags: ['cards', 'classic', 'strategy'],
  players: { min: 4, max: 4 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: true,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 10, max: 30 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<HeartsConfig> = {
  schema: configSchema,
  defaults: { target: 50 },
  presets: { quick: { target: 50 }, standard: { target: 100 } },
};
