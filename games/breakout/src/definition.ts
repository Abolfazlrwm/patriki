import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  MAX_TICKS,
  initialState,
  replayStep,
  rules,
  type BreakoutAction,
  type BreakoutConfig,
  type BreakoutEvent,
  type BreakoutState,
  type BreakoutView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<BreakoutState, BreakoutAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: MAX_TICKS,
  randomness: false,
});

export const definition: GameDefinition<
  BreakoutConfig,
  BreakoutState,
  BreakoutAction,
  BreakoutView,
  BreakoutEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
