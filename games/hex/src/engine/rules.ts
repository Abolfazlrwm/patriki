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
 * Hex on an n × n rhombus. Red (seat 0) moves first and joins the top and bottom edges; Blue
 * (seat 1) joins the left and right edges. Players place one stone per turn on any empty cell. To
 * balance the first-move advantage the swap ("pie") rule applies: on Blue's first turn Blue may
 * swap instead of placing, which turns Red's stone into a Blue stone mirrored across the long
 * diagonal; Red then moves. The board can never fill without a winner, so Hex has no draws.
 */
export type HexConfig = { readonly size: number };
export type HexAction = { readonly type: 'place'; readonly cell: number } | { readonly type: 'swap' };
export type Seat = 0 | 1;

export const SIZES = [7, 9, 11] as const;

export interface HexState {
  readonly size: number;
  /** -1 empty, 0 red, 1 blue. */
  readonly board: readonly number[];
  readonly turn: Seat;
  readonly moves: number;
  readonly swapped: boolean;
  readonly winner: Seat | null;
  /** Winning chain, for display. */
  readonly chain: readonly number[];
  readonly log: readonly LoggedAction<HexAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface HexView {
  readonly size: number;
  readonly board: readonly number[];
  readonly turn: Seat;
  readonly moves: number;
  readonly canSwap: boolean;
  readonly swapped: boolean;
  readonly winner: Seat | null;
  readonly chain: readonly number[];
  readonly last: number | null;
}

export type HexEvent = GameEvent &
  (
    | { readonly type: 'stone.placed'; readonly data: { readonly seat: Seat; readonly cell: number } }
    | { readonly type: 'stones.swapped'; readonly data: { readonly cell: number } }
  );

export const RESULT_KEYS = { connected: 'hex.result.connected' } as const;
export const ERROR_CODES = {
  finished: 'hex.finished',
  notYourTurn: 'hex.not-your-turn',
  occupied: 'hex.occupied',
  noSwap: 'hex.no-swap',
  bad: 'hex.bad-cell',
} as const;

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

export function neighbours(size: number, cell: number): number[] {
  const row = Math.floor(cell / size);
  const column = cell % size;
  const result: number[] = [];
  for (const [dr, dc] of [
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
  ] as const) {
    const r = row + dr;
    const c = column + dc;
    if (r >= 0 && r < size && c >= 0 && c < size) result.push(r * size + c);
  }
  return result;
}

const startsOn = (size: number, seat: Seat, cell: number) =>
  seat === 0 ? Math.floor(cell / size) === 0 : cell % size === 0;
const endsOn = (size: number, seat: Seat, cell: number) =>
  seat === 0 ? Math.floor(cell / size) === size - 1 : cell % size === size - 1;

/** A chain of `seat` joining its two edges, or an empty array. */
export function winningChain(size: number, board: readonly number[], seat: Seat): number[] {
  const previous = new Map<number, number>();
  const queue: number[] = [];
  for (let cell = 0; cell < size * size; cell += 1) {
    if (board[cell] === seat && startsOn(size, seat, cell)) {
      queue.push(cell);
      previous.set(cell, -1);
    }
  }
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head] ?? 0;
    if (endsOn(size, seat, cell)) {
      const chain: number[] = [];
      for (let at = cell; at !== -1; at = previous.get(at) ?? -1) chain.push(at);
      return chain;
    }
    for (const next of neighbours(size, cell)) {
      if (board[next] === seat && !previous.has(next)) {
        previous.set(next, cell);
        queue.push(next);
      }
    }
  }
  return [];
}

/**
 * Fewest empty cells `seat` still needs to join its edges (own stones cost 0, empty cells 1,
 * opposing stones block). Infinity when the seat can no longer connect.
 */
export function connectionDistance(size: number, board: readonly number[], seat: Seat): number {
  const total = size * size;
  const dist = Array.from({ length: total }, () => Infinity);
  const deque: number[] = [];
  for (let cell = 0; cell < total; cell += 1) {
    if (!startsOn(size, seat, cell) || board[cell] === other(seat)) continue;
    const cost = board[cell] === seat ? 0 : 1;
    if (cost < (dist[cell] ?? Infinity)) {
      dist[cell] = cost;
      if (cost === 0) deque.unshift(cell);
      else deque.push(cell);
    }
  }
  while (deque.length > 0) {
    const cell = deque.shift() ?? 0;
    const base = dist[cell] ?? Infinity;
    for (const next of neighbours(size, cell)) {
      if (board[next] === other(seat)) continue;
      const cost = base + (board[next] === seat ? 0 : 1);
      if (cost < (dist[next] ?? Infinity)) {
        dist[next] = cost;
        if (board[next] === seat) deque.unshift(next);
        else deque.push(next);
      }
    }
  }
  let best = Infinity;
  for (let cell = 0; cell < total; cell += 1)
    if (endsOn(size, seat, cell)) best = Math.min(best, dist[cell] ?? Infinity);
  return best;
}

export function initialState(setup: JsonValue = null, origin: RngState | null = null): HexState | null {
  if (typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const size = (setup as Readonly<Record<string, JsonValue>>)['size'];
  if (typeof size !== 'number' || !(SIZES as readonly number[]).includes(size)) return null;
  return {
    size,
    board: Array.from({ length: size * size }, () => -1),
    turn: 0,
    moves: 0,
    swapped: false,
    winner: null,
    chain: [],
    log: [],
    setup: { size },
    origin,
  };
}

const canSwap = (state: HexState) => state.moves === 1 && state.turn === 1 && !state.swapped;

export function validate(state: HexState, action: HexAction, actor: SeatIndex): Validation {
  if (state.winner !== null) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.type === 'swap') return canSwap(state) ? { ok: true } : { ok: false, code: ERROR_CODES.noSwap };
  if (!Number.isInteger(action.cell) || action.cell < 0 || action.cell >= state.size * state.size)
    return { ok: false, code: ERROR_CODES.bad };
  return state.board[action.cell] === -1 ? { ok: true } : { ok: false, code: ERROR_CODES.occupied };
}

export function play(
  state: HexState,
  action: HexAction,
  actor: SeatIndex,
): { state: HexState; events: HexEvent[] } {
  const seat: Seat = actor === 1 ? 1 : 0;
  const log = [...state.log, { seat, action }];
  if (action.type === 'swap') {
    const red = state.board.findIndex((value) => value === 0);
    const row = Math.floor(red / state.size);
    const column = red % state.size;
    const mirrored = column * state.size + row;
    const board = state.board.map(() => -1);
    board[mirrored] = 1;
    return {
      state: { ...state, board, swapped: true, turn: 0, moves: state.moves + 1, log },
      events: [{ type: 'stones.swapped', data: { cell: mirrored } }],
    };
  }
  const board = [...state.board];
  board[action.cell] = seat;
  const chain = winningChain(state.size, board, seat);
  const won = chain.length > 0;
  return {
    state: {
      ...state,
      board,
      turn: won ? seat : other(seat),
      moves: state.moves + 1,
      winner: won ? seat : null,
      chain,
      log,
    },
    events: [{ type: 'stone.placed', data: { seat, cell: action.cell } }],
  };
}

export const replayStep = (state: HexState, seat: number, action: HexAction): HexState | null =>
  validate(state, action, seat).ok ? play(state, action, seat).state : null;

export function viewOf(state: HexState, _viewer: Viewer): HexView {
  const lastAction = state.log.at(-1)?.action;
  const last =
    lastAction?.type === 'place'
      ? lastAction.cell
      : lastAction?.type === 'swap'
        ? state.board.findIndex((value) => value === 1)
        : null;
  return {
    size: state.size,
    board: state.board,
    turn: state.turn,
    moves: state.moves,
    canSwap: canSwap(state),
    swapped: state.swapped,
    winner: state.winner,
    chain: state.chain,
    last,
  };
}

function status(state: HexState): GameStatus {
  if (state.winner === null) return { phase: 'ongoing' };
  return {
    phase: 'finished',
    result: winResult(state.winner, 2, RESULT_KEYS.connected, { moves: state.moves }),
  };
}

export const rules: GameRules<HexConfig, HexState, HexAction, HexView, HexEvent> = {
  setup: ({ config }) => {
    const state = initialState({ size: config.size });
    if (!state) throw new Error('hex setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (state.winner === null ? [state.turn] : []),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions: (state, actor) => {
    if (state.winner !== null || actor !== state.turn) return [];
    const places = state.board.flatMap((value, cell) =>
      value === -1 ? [{ type: 'place' as const, cell }] : [],
    );
    return canSwap(state) ? [{ type: 'swap' as const }, ...places] : places;
  },
};
