import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  replayStep,
  rules,
  type MemoryMatchAction,
  type MemoryMatchConfig,
  type MemoryMatchEvent,
  type MemoryMatchState,
  type MemoryMatchView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<MemoryMatchState, MemoryMatchAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: 600,
  randomness: true,
});

export const definition: GameDefinition<
  MemoryMatchConfig,
  MemoryMatchState,
  MemoryMatchAction,
  MemoryMatchView,
  MemoryMatchEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
