import {
  scoreResult,
  type GameEvent,
  type GameRules,
  type GameStatus,
  type JsonValue,
  type LoggedAction,
  type RngState,
  type Validation,
} from '@patriki/game-sdk';

/**
 * Mancala with Kalah rules (six pits per side, four seeds per pit). Board indices run
 * counter-clockwise: 0–5 are seat 0's pits, 6 its store, 7–12 seat 1's pits, 13 its store.
 * A last seed in your own store gives another turn; a last seed in one of your empty pits captures
 * it together with the opposite pit. When one side is empty, the other side's seeds go to its owner.
 */
export const PITS = 6;
export const SEEDS = 4;
export const STORE: readonly [number, number] = [6, 13];
export type Seat = 0 | 1;
export type MancalaConfig = Readonly<Record<string, never>>;
export type MancalaAction = { readonly type: 'sow'; readonly pit: number };

export interface MancalaState {
  readonly board: readonly number[];
  readonly turn: Seat;
  readonly over: boolean;
  readonly log: readonly LoggedAction<MancalaAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface MancalaView {
  readonly board: readonly number[];
  readonly turn: Seat;
  readonly over: boolean;
  readonly lastPit: number | null;
}

export type MancalaEvent = GameEvent &
  (
    | {
        readonly type: 'seeds.sown';
        readonly data: {
          readonly seat: Seat;
          readonly pit: number;
          readonly lastIndex: number;
          readonly extraTurn: boolean;
          readonly captured: number;
        };
      }
    | { readonly type: 'game.over'; readonly data: { readonly stores: readonly [number, number] } }
  );

export const RESULT_KEYS = { seeds: 'mancala.result.seeds', draw: 'mancala.result.draw' } as const;
export const ERROR_CODES = {
  finished: 'mancala.finished',
  notYourTurn: 'mancala.not-your-turn',
  empty: 'mancala.empty-pit',
} as const;

/** Board index of `seat`'s pit number `pit` (0–5). */
export const pitIndex = (seat: Seat, pit: number): number => seat * (PITS + 1) + pit;

export function initialState(setup: JsonValue = null, _origin: RngState | null = null): MancalaState | null {
  if (setup !== null) return null;
  const board = Array.from({ length: 14 }, (_, index) => (index === 6 || index === 13 ? 0 : SEEDS));
  return { board, turn: 0, over: false, log: [], setup: null, origin: null };
}

export function validate(state: MancalaState, action: MancalaAction, actor: number): Validation {
  if (state.over) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if ((state.board[pitIndex(state.turn, action.pit)] ?? 0) === 0)
    return { ok: false, code: ERROR_CODES.empty };
  return { ok: true };
}

/** Pure sowing step shared by the rules and the AI. */
export function sow(
  board: readonly number[],
  seat: Seat,
  pit: number,
): { board: number[]; lastIndex: number; extraTurn: boolean; captured: number; over: boolean } {
  const next = [...board];
  let index = pitIndex(seat, pit);
  let seeds = next[index] ?? 0;
  next[index] = 0;
  const skip = STORE[seat === 0 ? 1 : 0];
  while (seeds > 0) {
    index = (index + 1) % 14;
    if (index === skip) continue;
    next[index] = (next[index] ?? 0) + 1;
    seeds -= 1;
  }
  const ownStore = STORE[seat];
  let captured = 0;
  const ownPit = index >= pitIndex(seat, 0) && index < pitIndex(seat, PITS);
  if (ownPit && next[index] === 1) {
    const opposite = 12 - index;
    const across = next[opposite] ?? 0;
    if (across > 0) {
      captured = across + 1;
      next[ownStore] = (next[ownStore] ?? 0) + captured;
      next[index] = 0;
      next[opposite] = 0;
    }
  }
  const sideEmpty = (s: Seat) =>
    next.slice(pitIndex(s, 0), pitIndex(s, PITS)).every((seedsInPit) => seedsInPit === 0);
  const over = sideEmpty(0) || sideEmpty(1);
  if (over) {
    for (const s of [0, 1] as const) {
      for (let p = 0; p < PITS; p += 1) {
        const at = pitIndex(s, p);
        next[STORE[s]] = (next[STORE[s]] ?? 0) + (next[at] ?? 0);
        next[at] = 0;
      }
    }
  }
  return { board: next, lastIndex: index, extraTurn: !over && index === ownStore, captured, over };
}

export function play(
  state: MancalaState,
  action: MancalaAction,
): { state: MancalaState; events: MancalaEvent[] } {
  const seat = state.turn;
  const result = sow(state.board, seat, action.pit);
  const events: MancalaEvent[] = [
    {
      type: 'seeds.sown',
      data: {
        seat,
        pit: action.pit,
        lastIndex: result.lastIndex,
        extraTurn: result.extraTurn,
        captured: result.captured,
      },
    },
  ];
  if (result.over)
    events.push({ type: 'game.over', data: { stores: [result.board[6] ?? 0, result.board[13] ?? 0] } });
  return {
    state: {
      ...state,
      board: result.board,
      turn: result.over || result.extraTurn ? seat : seat === 0 ? 1 : 0,
      over: result.over,
      log: [...state.log, { seat, action }],
    },
    events,
  };
}

export const replayStep = (state: MancalaState, seat: number, action: MancalaAction): MancalaState | null =>
  validate(state, action, seat).ok ? play(state, action).state : null;

export const viewOf = (state: MancalaState): MancalaView => ({
  board: state.board,
  turn: state.turn,
  over: state.over,
  lastPit: state.log.at(-1)?.action.pit ?? null,
});

function status(state: MancalaState): GameStatus {
  if (!state.over) return { phase: 'ongoing' };
  const stores = [state.board[6] ?? 0, state.board[13] ?? 0];
  return {
    phase: 'finished',
    result: scoreResult(stores, stores[0] === stores[1] ? RESULT_KEYS.draw : RESULT_KEYS.seeds, {
      stats: { moves: state.log.length },
    }),
  };
}

export const rules: GameRules<MancalaConfig, MancalaState, MancalaAction, MancalaView, MancalaEvent> = {
  setup: () => {
    const state = initialState();
    if (!state) throw new Error('mancala setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (state.over ? [] : [state.turn]),
  validate: (state, action, actor) => validate(state, action, actor),
  apply: (state, action) => play(state, action),
  view: viewOf,
  status,
  legalActions: (state, actor) =>
    state.over || actor !== state.turn
      ? []
      : Array.from({ length: PITS }, (_, pit) => pit)
          .filter((pit) => (state.board[pitIndex(state.turn, pit)] ?? 0) > 0)
          .map((pit) => ({ type: 'sow' as const, pit })),
};
