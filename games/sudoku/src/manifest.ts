import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { SudokuConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'sudoku';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'sudoku.name',
  descriptionKey: 'sudoku.description',
  rulesKey: 'sudoku.rules',
  category: 'puzzle',
  tags: ['puzzle', 'classic'],
  players: { min: 1, max: 1 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: false, localMultiplayer: false },
  rankable: false,
  estimatedMinutes: { min: 5, max: 30 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<SudokuConfig> = {
  schema: configSchema,
  defaults: { clues: 40 },
  presets: { easy: { clues: 40 }, medium: { clues: 32 }, hard: { clues: 26 } },
};
