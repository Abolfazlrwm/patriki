import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { TicTacToeConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'tic-tac-toe';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'tic-tac-toe.name',
  descriptionKey: 'tic-tac-toe.description',
  rulesKey: 'tic-tac-toe.rules',
  category: 'board',
  tags: ['board', 'classic', 'casual'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'none',
  modes: { online: true, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: true,
  estimatedMinutes: { min: 1, max: 3 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<TicTacToeConfig> = {
  schema: configSchema,
  defaults: {},
};
