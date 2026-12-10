import {
  drawResult,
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
 * Quoridor for two players on a 9 × 9 board. Seat 0 starts at the bottom centre and must reach the
 * top row; seat 1 starts at the top centre and must reach the bottom row. Each player has 10 walls.
 * On your turn either move your pawn one square orthogonally, or place a wall (two squares long,
 * horizontal or vertical, in the grooves between squares). Walls may not overlap or cross, and may
 * never cut off either player's last path to the goal. A pawn facing the opponent may jump over it;
 * if a wall or the board edge is behind the opponent, it may step diagonally beside it instead.
 * House rule: a game that reaches 400 moves without a winner is a draw.
 */
export type QuoridorConfig = Readonly<Record<string, never>>;
export type Orientation = 'h' | 'v';
export type QuoridorAction =
  | { readonly type: 'move'; readonly to: number }
  | { readonly type: 'wall'; readonly orientation: Orientation; readonly slot: number };
export type Seat = 0 | 1;

export const N = 9;
export const SLOTS = 8;
export const WALLS = 10;
export const MOVE_LIMIT = 400;

export interface Board {
  readonly pawns: readonly [number, number];
  /** Horizontal walls by slot r*8+c: below row r, spanning columns c and c+1. */
  readonly h: readonly boolean[];
  /** Vertical walls by slot r*8+c: right of column c, spanning rows r and r+1. */
  readonly v: readonly boolean[];
}

export interface QuoridorState extends Board {
  readonly walls: readonly [number, number];
  readonly turn: Seat;
  readonly moves: number;
  readonly winner: Seat | null;
  readonly drawn: boolean;
  readonly log: readonly LoggedAction<QuoridorAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface QuoridorView extends Board {
  readonly walls: readonly [number, number];
  readonly turn: Seat;
  readonly moves: number;
  readonly winner: Seat | null;
  readonly over: boolean;
  /** Squares the player to move can step or jump to. */
  readonly targets: readonly number[];
  /** Shortest remaining path of each pawn. */
  readonly distances: readonly [number, number];
}

export type QuoridorEvent = GameEvent &
  (
    | { readonly type: 'pawn.moved'; readonly data: { readonly seat: Seat; readonly to: number } }
    | {
        readonly type: 'wall.placed';
        readonly data: { readonly seat: Seat; readonly orientation: Orientation; readonly slot: number };
      }
  );

export const RESULT_KEYS = { goal: 'quoridor.result.goal', limit: 'quoridor.result.limit' } as const;
export const ERROR_CODES = {
  finished: 'quoridor.finished',
  notYourTurn: 'quoridor.not-your-turn',
  badMove: 'quoridor.bad-move',
  noWalls: 'quoridor.no-walls',
  badWall: 'quoridor.bad-wall',
  blocks: 'quoridor.blocks-path',
} as const;

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
const goalRow = (seat: Seat) => (seat === 0 ? 0 : N - 1);
const rc = (cell: number) => [Math.floor(cell / N), cell % N] as const;
const slotAt = (r: number, c: number) => (r >= 0 && r < SLOTS && c >= 0 && c < SLOTS ? r * SLOTS + c : -1);
const wallAt = (walls: readonly boolean[], r: number, c: number) => {
  const slot = slotAt(r, c);
  return slot >= 0 && walls[slot] === true;
};

/** Whether a wall separates two orthogonally adjacent squares. */
export function blocked(board: Pick<Board, 'h' | 'v'>, from: number, to: number): boolean {
  const [r1, c1] = rc(from);
  const [r2, c2] = rc(to);
  if (c1 === c2) {
    const top = Math.min(r1, r2);
    return wallAt(board.h, top, c1) || wallAt(board.h, top, c1 - 1);
  }
  const left = Math.min(c1, c2);
  return wallAt(board.v, r1, left) || wallAt(board.v, r1 - 1, left);
}

function steps(cell: number): number[] {
  const [r, c] = rc(cell);
  const result: number[] = [];
  if (r > 0) result.push(cell - N);
  if (r < N - 1) result.push(cell + N);
  if (c > 0) result.push(cell - 1);
  if (c < N - 1) result.push(cell + 1);
  return result;
}

/** Shortest number of steps from `from` to the goal row of `seat`, ignoring pawns (Infinity if cut off). */
export function pathLength(board: Pick<Board, 'h' | 'v'>, from: number, seat: Seat): number {
  const goal = goalRow(seat);
  const dist = new Map<number, number>([[from, 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head] ?? 0;
    const d = dist.get(cell) ?? 0;
    if (rc(cell)[0] === goal) return d;
    for (const next of steps(cell)) {
      if (dist.has(next) || blocked(board, cell, next)) continue;
      dist.set(next, d + 1);
      queue.push(next);
    }
  }
  return Infinity;
}

/** Squares the pawn of `seat` may reach this turn (steps, straight jumps and diagonal side-steps). */
export function pawnTargets(board: Board, seat: Seat): number[] {
  const me = board.pawns[seat];
  const them = board.pawns[other(seat)];
  const result: number[] = [];
  for (const next of steps(me)) {
    if (blocked(board, me, next)) continue;
    if (next !== them) {
      result.push(next);
      continue;
    }
    const beyond = next + (next - me);
    const straight = steps(next).includes(beyond) && !blocked(board, next, beyond);
    if (straight) {
      result.push(beyond);
      continue;
    }
    for (const side of steps(next)) {
      if (side === me || side === beyond || blocked(board, next, side)) continue;
      result.push(side);
    }
  }
  return result;
}

/** Whether a wall can be placed (no overlap, no crossing, both players keep a path). */
export function wallProblem(board: Board, orientation: Orientation, slot: number): 'bad' | 'blocks' | null {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SLOTS * SLOTS) return 'bad';
  const r = Math.floor(slot / SLOTS);
  const c = slot % SLOTS;
  if (orientation === 'h') {
    if (board.h[slot] || wallAt(board.h, r, c - 1) || wallAt(board.h, r, c + 1) || board.v[slot])
      return 'bad';
  } else if (board.v[slot] || wallAt(board.v, r - 1, c) || wallAt(board.v, r + 1, c) || board.h[slot])
    return 'bad';
  const next = withWall(board, orientation, slot);
  if (
    !Number.isFinite(pathLength(next, next.pawns[0], 0)) ||
    !Number.isFinite(pathLength(next, next.pawns[1], 1))
  )
    return 'blocks';
  return null;
}

export function withWall<B extends Board>(board: B, orientation: Orientation, slot: number): B {
  const walls = [...board[orientation]];
  walls[slot] = true;
  return { ...board, [orientation]: walls };
}

export function initialState(setup: JsonValue = null, origin: RngState | null = null): QuoridorState | null {
  if (setup !== null) return null;
  const empty = Array.from({ length: SLOTS * SLOTS }, () => false);
  return {
    pawns: [(N - 1) * N + 4, 4],
    h: empty,
    v: empty,
    walls: [WALLS, WALLS],
    turn: 0,
    moves: 0,
    winner: null,
    drawn: false,
    log: [],
    setup: null,
    origin,
  };
}

const over = (state: QuoridorState) => state.winner !== null || state.drawn;

export function validate(state: QuoridorState, action: QuoridorAction, actor: SeatIndex): Validation {
  if (over(state)) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.type === 'move')
    return pawnTargets(state, state.turn).includes(action.to)
      ? { ok: true }
      : { ok: false, code: ERROR_CODES.badMove };
  if (state.walls[state.turn] <= 0) return { ok: false, code: ERROR_CODES.noWalls };
  const problem = wallProblem(state, action.orientation, action.slot);
  return problem === null
    ? { ok: true }
    : { ok: false, code: problem === 'blocks' ? ERROR_CODES.blocks : ERROR_CODES.badWall };
}

export function play(
  state: QuoridorState,
  action: QuoridorAction,
  actor: SeatIndex,
): { state: QuoridorState; events: QuoridorEvent[] } {
  const seat: Seat = actor === 1 ? 1 : 0;
  const log = [...state.log, { seat, action }];
  const moves = state.moves + 1;
  if (action.type === 'move') {
    const pawns: [number, number] = [state.pawns[0], state.pawns[1]];
    pawns[seat] = action.to;
    const won = rc(action.to)[0] === goalRow(seat);
    return {
      state: {
        ...state,
        pawns,
        moves,
        turn: won ? seat : other(seat),
        winner: won ? seat : null,
        drawn: !won && moves >= MOVE_LIMIT,
        log,
      },
      events: [{ type: 'pawn.moved', data: { seat, to: action.to } }],
    };
  }
  const walls: [number, number] = [state.walls[0], state.walls[1]];
  walls[seat] -= 1;
  return {
    state: {
      ...withWall(state, action.orientation, action.slot),
      walls,
      moves,
      turn: other(seat),
      drawn: moves >= MOVE_LIMIT,
      log,
    },
    events: [{ type: 'wall.placed', data: { seat, orientation: action.orientation, slot: action.slot } }],
  };
}

export const replayStep = (
  state: QuoridorState,
  seat: number,
  action: QuoridorAction,
): QuoridorState | null => (validate(state, action, seat).ok ? play(state, action, seat).state : null);

export function viewOf(state: QuoridorState, _viewer: Viewer): QuoridorView {
  return {
    pawns: state.pawns,
    h: state.h,
    v: state.v,
    walls: state.walls,
    turn: state.turn,
    moves: state.moves,
    winner: state.winner,
    over: over(state),
    targets: over(state) ? [] : pawnTargets(state, state.turn),
    distances: [pathLength(state, state.pawns[0], 0), pathLength(state, state.pawns[1], 1)],
  };
}

function status(state: QuoridorState): GameStatus {
  if (state.winner !== null)
    return {
      phase: 'finished',
      result: winResult(state.winner, 2, RESULT_KEYS.goal, { moves: state.moves }),
    };
  if (state.drawn) return { phase: 'finished', result: drawResult(2, RESULT_KEYS.limit) };
  return { phase: 'ongoing' };
}

export const rules: GameRules<QuoridorConfig, QuoridorState, QuoridorAction, QuoridorView, QuoridorEvent> = {
  setup: () => {
    const state = initialState();
    if (!state) throw new Error('quoridor setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (over(state) ? [] : [state.turn]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions: (state, actor) => {
    if (over(state) || actor !== state.turn) return [];
    const actions: QuoridorAction[] = pawnTargets(state, state.turn).map((to) => ({ type: 'move', to }));
    if (state.walls[state.turn] > 0) {
      for (let slot = 0; slot < SLOTS * SLOTS; slot += 1) {
        for (const orientation of ['h', 'v'] as const)
          if (wallProblem(state, orientation, slot) === null)
            actions.push({ type: 'wall', orientation, slot });
      }
    }
    return actions;
  },
};
