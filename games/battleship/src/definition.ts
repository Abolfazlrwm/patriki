import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  replayStep,
  rules,
  type BattleshipAction,
  type BattleshipConfig,
  type BattleshipEvent,
  type BattleshipState,
  type BattleshipView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<BattleshipState, BattleshipAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: 260,
  randomness: true,
});

export const definition: GameDefinition<
  BattleshipConfig,
  BattleshipState,
  BattleshipAction,
  BattleshipView,
  BattleshipEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
