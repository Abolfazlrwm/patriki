import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { MinesweeperConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'minesweeper';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'minesweeper.name',
  descriptionKey: 'minesweeper.description',
  rulesKey: 'minesweeper.rules',
  category: 'puzzle',
  tags: ['puzzle', 'classic', 'casual'],
  players: { min: 1, max: 1 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: false, localMultiplayer: false },
  rankable: false,
  estimatedMinutes: { min: 2, max: 20 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<MinesweeperConfig> = {
  schema: configSchema,
  defaults: { rows: 9, columns: 9, mines: 10 },
  presets: {
    beginner: { rows: 9, columns: 9, mines: 10 },
    intermediate: { rows: 16, columns: 16, mines: 40 },
    expert: { rows: 16, columns: 30, mines: 99 },
  },
};
