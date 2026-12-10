import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { Merge2048Config } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'merge-2048';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'merge-2048.name',
  descriptionKey: 'merge-2048.description',
  rulesKey: 'merge-2048.rules',
  category: 'puzzle',
  tags: ['puzzle', 'casual'],
  players: { min: 1, max: 1 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: false, localMultiplayer: false },
  rankable: false,
  estimatedMinutes: { min: 3, max: 20 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<Merge2048Config> = {
  schema: configSchema,
  defaults: { target: 2048 },
  presets: { quick: { target: 512 }, classic: { target: 2048 }, long: { target: 4096 } },
};
