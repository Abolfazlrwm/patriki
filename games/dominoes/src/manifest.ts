import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { DominoesConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'dominoes';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'dominoes.name',
  descriptionKey: 'dominoes.description',
  rulesKey: 'dominoes.rules',
  category: 'board',
  tags: ['classic', 'casual', 'party'],
  players: { min: 2, max: 2 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: true,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 5, max: 15 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<DominoesConfig> = {
  schema: configSchema,
  defaults: {},
};
