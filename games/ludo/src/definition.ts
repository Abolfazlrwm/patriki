import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  ACTION_LIMIT,
  initialState,
  replayStep,
  rules,
  type LudoAction,
  type LudoConfig,
  type LudoEvent,
  type LudoState,
  type LudoView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<LudoState, LudoAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: ACTION_LIMIT,
  randomness: true,
});

export const definition: GameDefinition<LudoConfig, LudoState, LudoAction, LudoView, LudoEvent> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
