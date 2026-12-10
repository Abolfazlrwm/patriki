import type { GameConfigSpec, GameMetadata } from '@patriki/game-sdk';
import type { RockPaperScissorsConfig } from './engine/rules.js';
import { configSchema } from './schema.js';

export const GAME_ID = 'rock-paper-scissors';

/** Lightweight metadata used by registries, menus and the server (no engine code). */
export const metadata: GameMetadata = {
  id: GAME_ID,
  engineVersion: '1.0.0',
  sdkApi: 1,
  nameKey: 'rock-paper-scissors.name',
  descriptionKey: 'rock-paper-scissors.description',
  rulesKey: 'rock-paper-scissors.rules',
  category: 'party',
  tags: ['party', 'casual', 'classic'],
  players: { min: 2, max: 2 },
  tempo: 'simultaneous',
  supportsAsync: false,
  supportsDrawOffer: false,
  hiddenInformation: true,
  randomness: 'none',
  modes: { online: true, lan: false, offlineAI: true, localMultiplayer: true },
  rankable: true,
  estimatedMinutes: { min: 1, max: 3 },
  rendererKind: 'react',
  replayPolicy: 'actions',
};

export const config: GameConfigSpec<RockPaperScissorsConfig> = {
  schema: configSchema,
  defaults: { bestOf: 3 },
  presets: { single: { bestOf: 1 }, bestOfThree: { bestOf: 3 }, bestOfFive: { bestOf: 5 } },
};
