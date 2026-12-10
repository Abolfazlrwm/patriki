import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  MOVE_LIMIT,
  replayStep,
  rules,
  type BackgammonAction,
  type BackgammonConfig,
  type BackgammonEvent,
  type BackgammonState,
  type BackgammonView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<BackgammonState, BackgammonAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: MOVE_LIMIT,
  randomness: true,
});

export const definition: GameDefinition<
  BackgammonConfig,
  BackgammonState,
  BackgammonAction,
  BackgammonView,
  BackgammonEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
