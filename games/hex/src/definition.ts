import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  replayStep,
  rules,
  type HexAction,
  type HexConfig,
  type HexEvent,
  type HexState,
  type HexView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<HexState, HexAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: 130,
  randomness: false,
});

export const definition: GameDefinition<HexConfig, HexState, HexAction, HexView, HexEvent> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
