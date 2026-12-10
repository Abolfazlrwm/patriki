import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { HangmanConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'hangman';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'hangman.name',
  descriptionKey: 'hangman.description',
  rulesKey: 'hangman.rules',
  category: 'word',
  tags: ['party', 'casual', 'classic'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: true,
  randomness: 'none',
  modes: { online: false, lan: false, offlineAI: false, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 2, max: 6 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<HangmanConfig> = {
  schema: configSchema,
  defaults: {},
};
