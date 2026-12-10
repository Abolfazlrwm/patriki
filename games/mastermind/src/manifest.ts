import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { MastermindConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'mastermind';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'mastermind.name',
  descriptionKey: 'mastermind.description',
  rulesKey: 'mastermind.rules',
  category: 'puzzle',
  tags: ['puzzle', 'classic', 'party'],
  players: { min: 1, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: true,
  randomness: 'seeded',
  modes: { online: true, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 3, max: 10 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<MastermindConfig> = {
  schema: configSchema,
  defaults: { colors: 6, pegs: 4, maxGuesses: 10 },
  presets: { classic: { colors: 6, pegs: 4, maxGuesses: 10 }, hard: { colors: 8, pegs: 5, maxGuesses: 12 } },
};
