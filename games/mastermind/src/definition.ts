import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  replayStep,
  rules,
  type MastermindAction,
  type MastermindConfig,
  type MastermindEvent,
  type MastermindState,
  type MastermindView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<MastermindState, MastermindAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: 30,
  randomness: true,
});

export const definition: GameDefinition<
  MastermindConfig,
  MastermindState,
  MastermindAction,
  MastermindView,
  MastermindEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
