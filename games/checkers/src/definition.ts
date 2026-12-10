import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  replayStep,
  rules,
  type CheckersAction,
  type CheckersConfig,
  type CheckersEvent,
  type CheckersState,
  type CheckersView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<CheckersState, CheckersAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: 400,
  randomness: false,
});

export const definition: GameDefinition<
  CheckersConfig,
  CheckersState,
  CheckersAction,
  CheckersView,
  CheckersEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
