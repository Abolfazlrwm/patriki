import {
  winResult,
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
 * Go with Tromp–Taylor-style rules. Black (seat 0) moves first. A stone or chain without liberties
 * is captured; a move that would leave its own chain without liberties (suicide) is not allowed,
 * and no move may recreate an earlier whole-board position (positional superko). Passing is always
 * allowed; two passes in a row end the game. Scoring is by area: each player gets their stones on
 * the board plus empty regions that touch only their stones; White receives 7.5 points komi, so
 * there are no draws. There is no dead-stone agreement phase: capture dead stones before passing.
 * House rule: the game ends and is scored after 3 × the number of points moves.
 */
export type GoConfig = { readonly size: number };
export type GoAction = { readonly type: 'place'; readonly point: number } | { readonly type: 'pass' };
export type Seat = 0 | 1;

export const SIZES = [9, 13] as const;
export const KOMI = 7.5;
export const EMPTY = -1;

export interface GoState {
  readonly size: number;
  readonly board: readonly number[];
  readonly turn: Seat;
  readonly passes: number;
  readonly captures: readonly [number, number];
  /** Every board position so far (for superko). */
  readonly history: readonly string[];
  readonly moves: number;
  readonly over: boolean;
  readonly log: readonly LoggedAction<GoAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface GoView {
  readonly size: number;
  readonly board: readonly number[];
  readonly turn: Seat;
  readonly passes: number;
  readonly captures: readonly [number, number];
  readonly moves: number;
  readonly moveLimit: number;
  readonly over: boolean;
  readonly last: number | null;
  /** Area score now (stones + surrounded empty points; komi included for White). */
  readonly score: readonly [number, number];
  /** Empty points where the player to move may not play (suicide or superko). */
  readonly forbidden: readonly number[];
}

export type GoEvent = GameEvent &
  (
    | {
        readonly type: 'stone.placed';
        readonly data: { readonly seat: Seat; readonly point: number; readonly captured: number };
      }
    | { readonly type: 'turn.passed'; readonly data: { readonly seat: Seat } }
  );

export const RESULT_KEYS = { score: 'go.result.score' } as const;
export const ERROR_CODES = {
  finished: 'go.finished',
  notYourTurn: 'go.not-your-turn',
  occupied: 'go.occupied',
  suicide: 'go.suicide',
  superko: 'go.superko',
  bad: 'go.bad-point',
} as const;

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
export const moveLimit = (size: number) => size * size * 3;
const key = (board: readonly number[]) =>
  board.map((value) => (value === EMPTY ? '.' : value === 0 ? 'b' : 'w')).join('');

const neighbourCache = new Map<number, number[][]>();
export function neighbours(size: number, point: number): readonly number[] {
  let table = neighbourCache.get(size);
  if (!table) {
    table = Array.from({ length: size * size }, (_, p) => {
      const r = Math.floor(p / size);
      const c = p % size;
      const list: number[] = [];
      if (r > 0) list.push(p - size);
      if (r < size - 1) list.push(p + size);
      if (c > 0) list.push(p - 1);
      if (c < size - 1) list.push(p + 1);
      return list;
    });
    neighbourCache.set(size, table);
  }
  return table[point] ?? [];
}

/** The chain containing `point` and its liberties. */
export function chainAt(
  size: number,
  board: readonly number[],
  point: number,
): { stones: number[]; liberties: Set<number> } {
  const color = board[point];
  const stones = [point];
  const seen = new Set([point]);
  const liberties = new Set<number>();
  for (let i = 0; i < stones.length; i += 1) {
    for (const next of neighbours(size, stones[i] ?? 0)) {
      const value = board[next];
      if (value === EMPTY) liberties.add(next);
      else if (value === color && !seen.has(next)) {
        seen.add(next);
        stones.push(next);
      }
    }
  }
  return { stones, liberties };
}

/** Places a stone with captures; null for suicide. Does not check superko. */
export function placeStone(
  size: number,
  board: readonly number[],
  point: number,
  color: Seat,
): { board: number[]; captured: number } | null {
  const next = [...board];
  next[point] = color;
  let captured = 0;
  for (const adjacent of neighbours(size, point)) {
    if (next[adjacent] !== other(color)) continue;
    const chain = chainAt(size, next, adjacent);
    if (chain.liberties.size === 0) {
      for (const stone of chain.stones) next[stone] = EMPTY;
      captured += chain.stones.length;
    }
  }
  if (chainAt(size, next, point).liberties.size === 0) return null;
  return { board: next, captured };
}

/** Area score: stones plus empty regions bordered by one colour only; komi for White. */
export function areaScore(size: number, board: readonly number[]): [number, number] {
  const score: [number, number] = [0, KOMI];
  const seen = new Set<number>();
  board.forEach((value, point) => {
    if (value === 0 || value === 1) score[value] += 1;
    if (value !== EMPTY || seen.has(point)) return;
    const region = [point];
    seen.add(point);
    const borders = new Set<number>();
    for (let i = 0; i < region.length; i += 1) {
      for (const next of neighbours(size, region[i] ?? 0)) {
        const v = board[next] ?? EMPTY;
        if (v === EMPTY) {
          if (!seen.has(next)) {
            seen.add(next);
            region.push(next);
          }
        } else borders.add(v);
      }
    }
    if (borders.size === 1) {
      const owner = [...borders][0];
      if (owner === 0 || owner === 1) score[owner] += region.length;
    }
  });
  return score;
}

export function initialState(setup: JsonValue = null, origin: RngState | null = null): GoState | null {
  if (typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const size = (setup as Readonly<Record<string, JsonValue>>)['size'];
  if (typeof size !== 'number' || !(SIZES as readonly number[]).includes(size)) return null;
  const board = Array.from({ length: size * size }, () => EMPTY);
  return {
    size,
    board,
    turn: 0,
    passes: 0,
    captures: [0, 0],
    history: [key(board)],
    moves: 0,
    over: false,
    log: [],
    setup: { size },
    origin,
  };
}

/** Why a placement is illegal, or null. */
export function placementProblem(
  state: Pick<GoState, 'size' | 'board' | 'turn' | 'history'>,
  point: number,
): string | null {
  if (!Number.isInteger(point) || point < 0 || point >= state.size * state.size) return ERROR_CODES.bad;
  if (state.board[point] !== EMPTY) return ERROR_CODES.occupied;
  const placed = placeStone(state.size, state.board, point, state.turn);
  if (!placed) return ERROR_CODES.suicide;
  return state.history.includes(key(placed.board)) ? ERROR_CODES.superko : null;
}

export function validate(state: GoState, action: GoAction, actor: SeatIndex): Validation {
  if (state.over) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.type === 'pass') return { ok: true };
  const problem = placementProblem(state, action.point);
  return problem === null ? { ok: true } : { ok: false, code: problem };
}

export function play(
  state: GoState,
  action: GoAction,
  actor: SeatIndex,
): { state: GoState; events: GoEvent[] } {
  const seat: Seat = actor === 1 ? 1 : 0;
  const log = [...state.log, { seat, action }];
  const moves = state.moves + 1;
  const limitReached = moves >= moveLimit(state.size);
  if (action.type === 'pass') {
    const passes = state.passes + 1;
    return {
      state: { ...state, passes, turn: other(seat), moves, over: passes >= 2 || limitReached, log },
      events: [{ type: 'turn.passed', data: { seat } }],
    };
  }
  const placed = placeStone(state.size, state.board, action.point, seat);
  const board = placed?.board ?? state.board;
  const captured = placed?.captured ?? 0;
  const captures: [number, number] = [state.captures[0], state.captures[1]];
  captures[seat] += captured;
  return {
    state: {
      ...state,
      board,
      captures,
      passes: 0,
      turn: other(seat),
      history: [...state.history, key(board)],
      moves,
      over: limitReached,
      log,
    },
    events: [{ type: 'stone.placed', data: { seat, point: action.point, captured } }],
  };
}

export const replayStep = (state: GoState, seat: number, action: GoAction): GoState | null =>
  validate(state, action, seat).ok ? play(state, action, seat).state : null;

export function viewOf(state: GoState, _viewer: Viewer): GoView {
  const lastAction = state.log.at(-1)?.action;
  return {
    size: state.size,
    board: state.board,
    turn: state.turn,
    passes: state.passes,
    captures: state.captures,
    moves: state.moves,
    moveLimit: moveLimit(state.size),
    over: state.over,
    last: lastAction?.type === 'place' ? lastAction.point : null,
    score: areaScore(state.size, state.board),
    forbidden: state.over
      ? []
      : state.board.flatMap((value, point) =>
          value === EMPTY && placementProblem(state, point) !== null ? [point] : [],
        ),
  };
}

function status(state: GoState): GameStatus {
  if (!state.over) return { phase: 'ongoing' };
  const [black, white] = areaScore(state.size, state.board);
  return {
    phase: 'finished',
    result: winResult(black > white ? 0 : 1, 2, RESULT_KEYS.score, {
      black,
      white,
      margin: Math.abs(black - white),
    }),
  };
}

export const rules: GameRules<GoConfig, GoState, GoAction, GoView, GoEvent> = {
  setup: ({ config }) => {
    const state = initialState({ size: config.size });
    if (!state) throw new Error('go setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (state.over ? [] : [state.turn]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions: (state, actor) => {
    if (state.over || actor !== state.turn) return [];
    const places = state.board.flatMap((value, point) =>
      value === EMPTY && placementProblem(state, point) === null ? [{ type: 'place' as const, point }] : [],
    );
    return [...places, { type: 'pass' as const }];
  },
};
