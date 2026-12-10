import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { GoConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'go';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'go.name',
  descriptionKey: 'go.description',
  rulesKey: 'go.rules',
  category: 'board',
  tags: ['board', 'strategy', 'classic'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'none',
  modes: { online: true, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: true,
  estimatedMinutes: { min: 10, max: 40 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<GoConfig> = {
  schema: configSchema,
  defaults: { size: 9 },
  presets: { small: { size: 9 }, medium: { size: 13 } },
};
