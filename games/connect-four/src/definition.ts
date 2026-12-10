import { SerializationError, type GameDefinition, type JsonValue } from '@patriki/game-sdk';
import { landingRow } from './engine/board.js';
import {
  initialState,
  playColumn,
  rules,
  type ConnectFourAction,
  type ConnectFourConfig,
  type ConnectFourEvent,
  type ConnectFourState,
  type ConnectFourView,
} from './engine/rules.js';
import { config, metadata } from './manifest.js';
import { actionSchema, serializedStateSchema } from './schema.js';

/**
 * The state is serialized as its move list and rebuilt by replaying the moves through the rules,
 * so a stored or received state can never contain an impossible board.
 */
export const serializer = {
  stateVersion: 1,
  serialize: (state: ConnectFourState): JsonValue => ({ v: 1, moves: [...state.moves] }),
  deserialize: (json: JsonValue, fromVersion: number): ConnectFourState => {
    if (fromVersion !== 1)
      throw new SerializationError(`Unsupported connect-four state version ${fromVersion}`);
    const parsed = serializedStateSchema.safeParse(json);
    if (!parsed.success) throw new SerializationError(`Invalid connect-four state: ${parsed.error.message}`);
    let state = initialState();
    for (const column of parsed.data.moves) {
      if (state.winner !== null || state.draw || landingRow(state.board, column) === -1) {
        throw new SerializationError('Invalid connect-four state: impossible move sequence');
      }
      state = playColumn(state, column).state;
    }
    return state;
  },
};

export const definition: GameDefinition<
  ConnectFourConfig,
  ConnectFourState,
  ConnectFourAction,
  ConnectFourView,
  ConnectFourEvent
> = {
  metadata,
  config,
  actionSchema,
  rules,
  serializer,
};
