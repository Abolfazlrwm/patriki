import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { ConnectFourConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'connect-four';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'connect-four.name',
  descriptionKey: 'connect-four.description',
  rulesKey: 'connect-four.rules',
  category: 'board',
  tags: ['board', 'strategy', 'classic'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'none',
  modes: { online: true, lan: true, offlineAI: true, localMultiplayer: true },
  rankable: true,
  estimatedMinutes: { min: 3, max: 10 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<ConnectFourConfig> = {
  schema: configSchema,
  defaults: {},
};
