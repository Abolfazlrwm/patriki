import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  MOVE_LIMIT,
  initialState,
  replayStep,
  rules,
  type QuoridorAction,
  type QuoridorConfig,
  type QuoridorEvent,
  type QuoridorState,
  type QuoridorView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<QuoridorState, QuoridorAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: MOVE_LIMIT,
  randomness: false,
});

export const definition: GameDefinition<
  QuoridorConfig,
  QuoridorState,
  QuoridorAction,
  QuoridorView,
  QuoridorEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
