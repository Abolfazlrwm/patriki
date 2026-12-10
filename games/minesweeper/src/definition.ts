import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  replayStep,
  rules,
  type MinesweeperAction,
  type MinesweeperConfig,
  type MinesweeperEvent,
  type MinesweeperState,
  type MinesweeperView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<MinesweeperState, MinesweeperAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: 3000,
  randomness: true,
});

export const definition: GameDefinition<
  MinesweeperConfig,
  MinesweeperState,
  MinesweeperAction,
  MinesweeperView,
  MinesweeperEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
