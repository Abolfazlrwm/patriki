import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { HexConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'hex';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'hex.name',
  descriptionKey: 'hex.description',
  rulesKey: 'hex.rules',
  category: 'board',
  tags: ['board', 'strategy'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'none',
  modes: { online: true, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: true,
  estimatedMinutes: { min: 5, max: 20 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<HexConfig> = {
  schema: configSchema,
  defaults: { size: 9 },
  presets: { small: { size: 7 }, medium: { size: 9 }, large: { size: 11 } },
};
