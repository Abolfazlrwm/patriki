import { logSerializer, type GameDefinition } from '@patriki/game-sdk';
import {
  initialState,
  replayStep,
  rules,
  type Merge2048Action,
  type Merge2048Config,
  type Merge2048Event,
  type Merge2048State,
  type Merge2048View,
} from './engine/rules.js';
import { config, GAME_ID, metadata } from './manifest.js';
import { actionSchema } from './schema.js';

/**
 * The state is stored as its setup, RNG origin and action log, and rebuilt by replaying every action
 * through the rules, so a stored or received state can never describe an impossible position.
 */
export const serializer = logSerializer<Merge2048State, Merge2048Action>({
  gameId: GAME_ID,
  actionSchema,
  initial: initialState,
  step: replayStep,
  maxLog: 20000,
  randomness: true,
});

export const definition: GameDefinition<
  Merge2048Config,
  Merge2048State,
  Merge2048Action,
  Merge2048View,
  Merge2048Event
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
