import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { FreecellConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'freecell';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'freecell.name',
  descriptionKey: 'freecell.description',
  rulesKey: 'freecell.rules',
  category: 'card',
  tags: ['cards', 'puzzle', 'classic'],
  players: { min: 1, max: 1 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: false, localMultiplayer: false },
  rankable: false,
  estimatedMinutes: { min: 5, max: 20 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<FreecellConfig> = {
  schema: configSchema,
  defaults: {},
};
