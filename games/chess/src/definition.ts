import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  replayStep,
  rules,
  type ChessAction,
  type ChessConfig,
  type ChessEvent,
  type ChessState,
  type ChessView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<ChessState, ChessAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: 1200,
  randomness: false,
});

export const definition: GameDefinition<ChessConfig, ChessState, ChessAction, ChessView, ChessEvent> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
