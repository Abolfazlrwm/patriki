import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { DotsAndBoxesConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'dots-and-boxes';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'dots-and-boxes.name',
  descriptionKey: 'dots-and-boxes.description',
  rulesKey: 'dots-and-boxes.rules',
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
  estimatedMinutes: { min: 3, max: 12 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<DotsAndBoxesConfig> = {
  schema: configSchema,
  defaults: { rows: 4, columns: 4 },
  presets: {
    small: { rows: 3, columns: 3 },
    medium: { rows: 4, columns: 4 },
    large: { rows: 5, columns: 5 },
  },
};
