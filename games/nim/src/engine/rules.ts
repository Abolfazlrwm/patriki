import {
  winResult,
  type GameEvent,
  type GameRules,
  type GameStatus,
  type JsonValue,
  type LoggedAction,
  type RngState,
  type Validation,
} from '@patriki/game-sdk';

/** Normal-play Nim: take any number of objects from one pile; whoever takes the last object wins. */
export type Seat = 0 | 1;
export interface NimConfig {
  readonly piles: readonly number[];
}
export type NimAction = { readonly type: 'take'; readonly pile: number; readonly count: number };

export interface NimState {
  readonly piles: readonly number[];
  readonly turn: Seat;
  readonly winner: Seat | null;
  readonly log: readonly LoggedAction<NimAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface NimView {
  readonly piles: readonly number[];
  readonly turn: Seat;
  readonly winner: Seat | null;
  readonly last: NimAction | null;
}

export type NimEvent = GameEvent &
  (
    | {
        readonly type: 'objects.taken';
        readonly data: { readonly seat: Seat; readonly pile: number; readonly count: number };
      }
    | { readonly type: 'game.won'; readonly data: { readonly seat: Seat } }
  );

export const RESULT_KEYS = { last: 'nim.result.last' } as const;
export const ERROR_CODES = {
  finished: 'nim.finished',
  notYourTurn: 'nim.not-your-turn',
  noPile: 'nim.no-pile',
  tooMany: 'nim.too-many',
} as const;

const isPiles = (value: JsonValue): value is readonly number[] =>
  Array.isArray(value) &&
  value.length >= 1 &&
  value.length <= 5 &&
  value.every((pile) => typeof pile === 'number' && Number.isInteger(pile) && pile >= 1 && pile <= 15);

export function initialState(setup: JsonValue = [3, 4, 5], _origin: RngState | null = null): NimState | null {
  if (!isPiles(setup)) return null;
  return { piles: [...setup], turn: 0, winner: null, log: [], setup: [...setup], origin: null };
}

export function validate(state: NimState, action: NimAction, actor: number): Validation {
  if (state.winner !== null) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  const pile = state.piles[action.pile];
  if (pile === undefined || pile === 0) return { ok: false, code: ERROR_CODES.noPile };
  if (action.count > pile) return { ok: false, code: ERROR_CODES.tooMany };
  return { ok: true };
}

export function play(state: NimState, action: NimAction): { state: NimState; events: NimEvent[] } {
  const seat = state.turn;
  const piles = state.piles.map((pile, index) => (index === action.pile ? pile - action.count : pile));
  const won = piles.every((pile) => pile === 0);
  const events: NimEvent[] = [
    { type: 'objects.taken', data: { seat, pile: action.pile, count: action.count } },
  ];
  if (won) events.push({ type: 'game.won', data: { seat } });
  return {
    state: {
      ...state,
      piles,
      turn: seat === 0 ? 1 : 0,
      winner: won ? seat : null,
      log: [...state.log, { seat, action }],
    },
    events,
  };
}

export const replayStep = (state: NimState, seat: number, action: NimAction): NimState | null =>
  validate(state, action, seat).ok ? play(state, action).state : null;

export const viewOf = (state: NimState): NimView => ({
  piles: state.piles,
  turn: state.turn,
  winner: state.winner,
  last: state.log.at(-1)?.action ?? null,
});

const status = (state: NimState): GameStatus =>
  state.winner === null
    ? { phase: 'ongoing' }
    : {
        phase: 'finished',
        result: winResult(state.winner, 2, RESULT_KEYS.last, { moves: state.log.length }),
      };

export const rules: GameRules<NimConfig, NimState, NimAction, NimView, NimEvent> = {
  setup: ({ config }) => {
    const state = initialState([...config.piles]);
    if (!state) throw new Error('nim setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (state.winner === null ? [state.turn] : []),
  validate: (state, action, actor) => validate(state, action, actor),
  apply: (state, action) => play(state, action),
  view: viewOf,
  status,
  legalActions: (state, actor) =>
    state.winner !== null || actor !== state.turn
      ? []
      : state.piles.flatMap((pile, index) =>
          Array.from({ length: pile }, (_, k) => ({ type: 'take' as const, pile: index, count: k + 1 })),
        ),
};
