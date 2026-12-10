import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  replayStep,
  rules,
  type SudokuAction,
  type SudokuConfig,
  type SudokuEvent,
  type SudokuState,
  type SudokuView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<SudokuState, SudokuAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: 5000,
  randomness: true,
});

export const definition: GameDefinition<SudokuConfig, SudokuState, SudokuAction, SudokuView, SudokuEvent> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
