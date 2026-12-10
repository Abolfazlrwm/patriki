import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  replayStep,
  rules,
  type ReversiAction,
  type ReversiConfig,
  type ReversiEvent,
  type ReversiState,
  type ReversiView,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<ReversiState, ReversiAction>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: 60,
  randomness: false,
});

export const definition: GameDefinition<
  ReversiConfig,
  ReversiState,
  ReversiAction,
  ReversiView,
  ReversiEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
