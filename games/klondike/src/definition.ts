import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  MAX_ACTIONS,
  initialState,
  replayStep,
  rules,
  type KlondikeAction,
  type KlondikeConfig,
  type KlondikeEvent,
  type KlondikeState,
  type KlondikeView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<KlondikeState, KlondikeAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: MAX_ACTIONS,
  randomness: true,
});

export const definition: GameDefinition<
  KlondikeConfig,
  KlondikeState,
  KlondikeAction,
  KlondikeView,
  KlondikeEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
