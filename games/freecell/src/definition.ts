import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  MAX_ACTIONS,
  initialState,
  replayStep,
  rules,
  type FreecellAction,
  type FreecellConfig,
  type FreecellEvent,
  type FreecellState,
  type FreecellView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<FreecellState, FreecellAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: MAX_ACTIONS,
  randomness: true,
});

export const definition: GameDefinition<
  FreecellConfig,
  FreecellState,
  FreecellAction,
  FreecellView,
  FreecellEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
