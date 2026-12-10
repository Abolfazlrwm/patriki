import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { MemoryMatchConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'memory-match';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'memory-match.name',
  descriptionKey: 'memory-match.description',
  rulesKey: 'memory-match.rules',
  category: 'puzzle',
  tags: ['puzzle', 'party', 'casual'],
  players: { min: 1, max: 4 },
  tempo: 'turn-based',
  supportsAsync: true,
  supportsDrawOffer: false,
  hiddenInformation: false,
  randomness: 'seeded',
  modes: { online: false, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: false,
  estimatedMinutes: { min: 3, max: 12 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<MemoryMatchConfig> = {
  schema: configSchema,
  defaults: { pairs: 8 },
  presets: { small: { pairs: 8 }, medium: { pairs: 12 }, large: { pairs: 18 } },
};
