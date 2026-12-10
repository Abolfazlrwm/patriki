import {
  nextInt,
  rngOrigin,
  soloResult,
  type GameEvent,
  type GameRules,
  type GameStatus,
  type JsonValue,
  type LoggedAction,
  type RngState,
  type SeatIndex,
  type Validation,
  type Viewer,
} from '@patriki/game-sdk';

/**
 * 2048 on a 4 × 4 board. Each move slides every tile as far as possible in one direction; two
 * equal tiles that meet merge once per move into their sum, which is added to the score. A move
 * that changes nothing is not allowed. After every move a new tile appears on a random empty
 * square (2 with probability 9/10, otherwise 4), drawn from the session RNG. Reaching the target
 * tile wins; having no move left before that loses.
 */
export type Direction = 'up' | 'down' | 'left' | 'right';
export type Merge2048Config = { readonly target: number };
export type Merge2048Action = { readonly type: 'slide'; readonly direction: Direction };

export const SIZE = 4;
export const TARGETS = [512, 2048, 4096] as const;

export interface Merge2048State {
  /** Row-major, 0 for empty. */
  readonly board: readonly number[];
  readonly score: number;
  readonly target: number;
  readonly moves: number;
  readonly rng: RngState;
  readonly over: boolean;
  readonly won: boolean;
  readonly log: readonly LoggedAction<Merge2048Action>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface Merge2048View {
  readonly board: readonly number[];
  readonly score: number;
  readonly target: number;
  readonly moves: number;
  readonly best: number;
  readonly over: boolean;
  readonly won: boolean;
  /** Directions that would change the board. */
  readonly options: readonly Direction[];
}

export type Merge2048Event = GameEvent &
  (
    | {
        readonly type: 'tiles.slid';
        readonly data: {
          readonly direction: Direction;
          readonly gained: number;
          readonly spawned: number;
          readonly value: number;
        };
      }
    | { readonly type: 'tile.spawned'; readonly data: { readonly cell: number; readonly value: number } }
  );

export const RESULT_KEYS = {
  reached: 'merge-2048.result.reached',
  stuck: 'merge-2048.result.stuck',
} as const;
export const ERROR_CODES = { finished: 'merge-2048.finished', noChange: 'merge-2048.no-change' } as const;

/** Cells of each line in the order tiles travel towards. */
function lines(direction: Direction): number[][] {
  const result: number[][] = [];
  for (let i = 0; i < SIZE; i += 1) {
    const line: number[] = [];
    for (let j = 0; j < SIZE; j += 1) {
      if (direction === 'left') line.push(i * SIZE + j);
      if (direction === 'right') line.push(i * SIZE + (SIZE - 1 - j));
      if (direction === 'up') line.push(j * SIZE + i);
      if (direction === 'down') line.push((SIZE - 1 - j) * SIZE + i);
    }
    result.push(line);
  }
  return result;
}

/** The board after sliding (without a new tile) and the points gained. */
export function slide(
  board: readonly number[],
  direction: Direction,
): { board: number[]; gained: number; changed: boolean } {
  const next = [...board];
  let gained = 0;
  for (const line of lines(direction)) {
    const values = line.map((cell) => board[cell] ?? 0).filter((value) => value !== 0);
    const merged: number[] = [];
    for (let k = 0; k < values.length; k += 1) {
      const value = values[k] ?? 0;
      if (k + 1 < values.length && values[k + 1] === value) {
        merged.push(value * 2);
        gained += value * 2;
        k += 1;
      } else merged.push(value);
    }
    line.forEach((cell, index) => {
      next[cell] = merged[index] ?? 0;
    });
  }
  return { board: next, gained, changed: next.some((value, index) => value !== board[index]) };
}

export const movableDirections = (board: readonly number[]): Direction[] =>
  (['up', 'down', 'left', 'right'] as const).filter((direction) => slide(board, direction).changed);

function spawn(
  board: readonly number[],
  rng: RngState,
): { board: number[]; rng: RngState; cell: number; value: number } {
  const empty = board.flatMap((value, cell) => (value === 0 ? [cell] : []));
  const [pick, afterPick] = nextInt(rng, Math.max(1, empty.length));
  const [roll, afterRoll] = nextInt(afterPick, 10);
  const cell = empty[pick] ?? 0;
  const value = roll === 0 ? 4 : 2;
  const next = [...board];
  if (empty.length > 0) next[cell] = value;
  return { board: next, rng: afterRoll, cell, value };
}

export function initialState(setup: JsonValue = null, origin: RngState | null = null): Merge2048State | null {
  if (origin === null || typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const target = (setup as Readonly<Record<string, JsonValue>>)['target'];
  if (typeof target !== 'number' || !(TARGETS as readonly number[]).includes(target)) return null;
  let board: number[] = Array.from({ length: SIZE * SIZE }, () => 0);
  let rng = origin;
  for (let i = 0; i < 2; i += 1) {
    const spawned = spawn(board, rng);
    board = spawned.board;
    rng = spawned.rng;
  }
  return {
    board,
    score: 0,
    target,
    moves: 0,
    rng,
    over: false,
    won: false,
    log: [],
    setup: { target },
    origin,
  };
}

export function validate(state: Merge2048State, action: Merge2048Action, actor: SeatIndex): Validation {
  if (state.over || actor !== 0) return { ok: false, code: ERROR_CODES.finished };
  return slide(state.board, action.direction).changed
    ? { ok: true }
    : { ok: false, code: ERROR_CODES.noChange };
}

export function play(
  state: Merge2048State,
  action: Merge2048Action,
): { state: Merge2048State; events: Merge2048Event[] } {
  const slid = slide(state.board, action.direction);
  const spawned = spawn(slid.board, state.rng);
  const score = state.score + slid.gained;
  const won = spawned.board.some((value) => value >= state.target);
  const over = won || movableDirections(spawned.board).length === 0;
  return {
    state: {
      ...state,
      board: spawned.board,
      rng: spawned.rng,
      score,
      moves: state.moves + 1,
      won,
      over,
      log: [...state.log, { seat: 0, action }],
    },
    events: [
      {
        type: 'tiles.slid',
        data: {
          direction: action.direction,
          gained: slid.gained,
          spawned: spawned.cell,
          value: spawned.value,
        },
      },
    ],
  };
}

export const replayStep = (
  state: Merge2048State,
  seat: number,
  action: Merge2048Action,
): Merge2048State | null => (validate(state, action, seat).ok ? play(state, action).state : null);

export function viewOf(state: Merge2048State, _viewer: Viewer): Merge2048View {
  return {
    board: state.board,
    score: state.score,
    target: state.target,
    moves: state.moves,
    best: Math.max(...state.board),
    over: state.over,
    won: state.won,
    options: state.over ? [] : movableDirections(state.board),
  };
}

function status(state: Merge2048State): GameStatus {
  if (!state.over) return { phase: 'ongoing' };
  return {
    phase: 'finished',
    result: soloResult(state.won, state.won ? RESULT_KEYS.reached : RESULT_KEYS.stuck, {
      score: state.score,
      stats: { best: Math.max(...state.board), moves: state.moves },
    }),
  };
}

export const rules: GameRules<
  Merge2048Config,
  Merge2048State,
  Merge2048Action,
  Merge2048View,
  Merge2048Event
> = {
  setup: ({ seed, config }) => {
    const state = initialState({ target: config.target }, rngOrigin(seed));
    if (!state) throw new Error('2048 setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (state.over ? [] : [0]),
  validate,
  apply: (state, action) => play(state, action),
  view: viewOf,
  status,
  legalActions: (state, actor) =>
    state.over || actor !== 0
      ? []
      : movableDirections(state.board).map((direction) => ({ type: 'slide' as const, direction })),
};
