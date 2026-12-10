import {
  drawResult,
  winResult,
  type GameEvent,
  type GameRules,
  type GameStatus,
  type JsonValue,
  type LoggedAction,
  type RngState,
  type Validation,
} from '@patriki/game-sdk';

/**
 * Checkers (English draughts, WCDF rules): 8×8, 12 men each on dark squares; dark (seat 0) starts
 * at the bottom and moves first. Men move one square diagonally forward; kings move one square
 * diagonally in any direction. Capturing is compulsory and a capturing piece must keep jumping while
 * it can; any capture sequence may be chosen. A man reaching the far row is crowned and its move
 * ends. A player with no legal move loses. The game is drawn after 80 consecutive moves (40 each)
 * without a capture or a man's move.
 */
export type Seat = 0 | 1;
/** 0 empty, 1 dark man, 2 dark king, 3 light man, 4 light king. */
export type Piece = 0 | 1 | 2 | 3 | 4;
export type CheckersConfig = Readonly<Record<string, never>>;
export type CheckersAction = { readonly type: 'move'; readonly path: readonly number[] };

export const DRAW_PLIES = 80;

export interface CheckersState {
  readonly board: readonly Piece[];
  readonly turn: Seat;
  readonly quietPlies: number;
  readonly over: boolean;
  readonly winner: Seat | null;
  readonly log: readonly LoggedAction<CheckersAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface CheckersView {
  readonly board: readonly Piece[];
  readonly turn: Seat;
  /** Every complete legal move for the player to move (empty when the game is over). */
  readonly legal: readonly (readonly number[])[];
  readonly lastPath: readonly number[] | null;
  readonly quietPlies: number;
  readonly over: boolean;
  readonly winner: Seat | null;
}

export type CheckersEvent = GameEvent &
  (
    | {
        readonly type: 'piece.moved';
        readonly data: {
          readonly seat: Seat;
          readonly path: readonly number[];
          readonly captured: readonly number[];
          readonly crowned: boolean;
        };
      }
    | { readonly type: 'game.over'; readonly data: { readonly winner: Seat | null } }
  );

export const RESULT_KEYS = { blocked: 'checkers.result.no-moves', draw: 'checkers.result.draw' } as const;
export const ERROR_CODES = {
  finished: 'checkers.finished',
  notYourTurn: 'checkers.not-your-turn',
  illegal: 'checkers.illegal',
} as const;

export const ownerOf = (piece: Piece): Seat | null =>
  piece === 1 || piece === 2 ? 0 : piece === 3 || piece === 4 ? 1 : null;
export const isKing = (piece: Piece): boolean => piece === 2 || piece === 4;
const isDark = (cell: number) => (Math.floor(cell / 8) + (cell % 8)) % 2 === 1;

export function initialBoard(): Piece[] {
  return Array.from({ length: 64 }, (_, cell) => {
    if (!isDark(cell)) return 0;
    const row = Math.floor(cell / 8);
    if (row <= 2) return 3;
    if (row >= 5) return 1;
    return 0;
  });
}

const DIAGONALS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

function directions(piece: Piece): readonly (readonly [number, number])[] {
  if (isKing(piece)) return DIAGONALS;
  return ownerOf(piece) === 0 ? DIAGONALS.slice(0, 2) : DIAGONALS.slice(2);
}

const at = (row: number, column: number) =>
  row >= 0 && row < 8 && column >= 0 && column < 8 ? row * 8 + column : -1;

/** Capture continuations from `cell` for `piece` (board already reflects earlier jumps). */
function jumps(board: readonly Piece[], cell: number, piece: Piece, taken: readonly number[]): number[][] {
  const seat = ownerOf(piece);
  const row = Math.floor(cell / 8);
  const column = cell % 8;
  const paths: number[][] = [];
  for (const [dRow, dColumn] of directions(piece)) {
    const over = at(row + dRow, column + dColumn);
    const land = at(row + 2 * dRow, column + 2 * dColumn);
    if (over < 0 || land < 0 || taken.includes(over)) continue;
    const victim = board[over] ?? 0;
    if (victim === 0 || ownerOf(victim) === seat || board[land] !== 0) continue;
    const landRow = Math.floor(land / 8);
    const crowned = !isKing(piece) && ((seat === 0 && landRow === 0) || (seat === 1 && landRow === 7));
    const next = [...board];
    next[cell] = 0;
    next[land] = piece;
    const further = crowned ? [] : jumps(next, land, piece, [...taken, over]);
    if (further.length === 0) paths.push([land]);
    else for (const tail of further) paths.push([land, ...tail]);
  }
  return paths;
}

/** Every complete legal move for `seat` as a path of squares. */
export function legalMoves(board: readonly Piece[], seat: Seat): number[][] {
  const captures: number[][] = [];
  const quiet: number[][] = [];
  board.forEach((piece, cell) => {
    if (ownerOf(piece) !== seat) return;
    for (const tail of jumps(board, cell, piece, [])) captures.push([cell, ...tail]);
    if (captures.length > 0) return;
    const row = Math.floor(cell / 8);
    const column = cell % 8;
    for (const [dRow, dColumn] of directions(piece)) {
      const target = at(row + dRow, column + dColumn);
      if (target >= 0 && board[target] === 0) quiet.push([cell, target]);
    }
  });
  return captures.length > 0 ? captures : quiet;
}

/** Applies a legal path; returns the new board, captured squares and whether a man was crowned. */
export function movePiece(
  board: readonly Piece[],
  path: readonly number[],
): { board: Piece[]; captured: number[]; crowned: boolean } {
  const next = [...board];
  const from = path[0] ?? 0;
  const to = path.at(-1) ?? from;
  let piece = next[from] ?? 0;
  const captured: number[] = [];
  for (let index = 1; index < path.length; index += 1) {
    const a = path[index - 1] ?? 0;
    const b = path[index] ?? 0;
    if (Math.abs(b - a) > 9) {
      const over = (a + b) / 2;
      captured.push(over);
      next[over] = 0;
    }
  }
  next[from] = 0;
  const row = Math.floor(to / 8);
  const crowned = piece === 1 && row === 0 ? true : piece === 3 && row === 7;
  if (crowned) piece = piece === 1 ? 2 : 4;
  next[to] = piece;
  return { board: next, captured, crowned };
}

const samePath = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((cell, index) => cell === b[index]);

export function initialState(setup: JsonValue = null, _origin: RngState | null = null): CheckersState | null {
  if (setup !== null) return null;
  return {
    board: initialBoard(),
    turn: 0,
    quietPlies: 0,
    over: false,
    winner: null,
    log: [],
    setup: null,
    origin: null,
  };
}

export function validate(state: CheckersState, action: CheckersAction, actor: number): Validation {
  if (state.over) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (!legalMoves(state.board, state.turn).some((path) => samePath(path, action.path)))
    return { ok: false, code: ERROR_CODES.illegal };
  return { ok: true };
}

export function play(
  state: CheckersState,
  action: CheckersAction,
): { state: CheckersState; events: CheckersEvent[] } {
  const seat = state.turn;
  const movingMan = !isKing(state.board[action.path[0] ?? 0] ?? 0);
  const { board, captured, crowned } = movePiece(state.board, action.path);
  const quietPlies = captured.length > 0 || movingMan ? 0 : state.quietPlies + 1;
  const other: Seat = seat === 0 ? 1 : 0;
  const events: CheckersEvent[] = [
    { type: 'piece.moved', data: { seat, path: action.path, captured, crowned } },
  ];
  let over = false;
  let winner: Seat | null = null;
  if (legalMoves(board, other).length === 0) {
    over = true;
    winner = seat;
  } else if (quietPlies >= DRAW_PLIES) over = true;
  if (over) events.push({ type: 'game.over', data: { winner } });
  return {
    state: { ...state, board, turn: other, quietPlies, over, winner, log: [...state.log, { seat, action }] },
    events,
  };
}

export const replayStep = (
  state: CheckersState,
  seat: number,
  action: CheckersAction,
): CheckersState | null => (validate(state, action, seat).ok ? play(state, action).state : null);

export const viewOf = (state: CheckersState): CheckersView => ({
  board: state.board,
  turn: state.turn,
  legal: state.over ? [] : legalMoves(state.board, state.turn),
  lastPath: state.log.at(-1)?.action.path ?? null,
  quietPlies: state.quietPlies,
  over: state.over,
  winner: state.winner,
});

function status(state: CheckersState): GameStatus {
  if (!state.over) return { phase: 'ongoing' };
  const stats = { moves: state.log.length };
  return state.winner === null
    ? { phase: 'finished', result: drawResult(2, RESULT_KEYS.draw, stats) }
    : { phase: 'finished', result: winResult(state.winner, 2, RESULT_KEYS.blocked, stats) };
}

export const rules: GameRules<CheckersConfig, CheckersState, CheckersAction, CheckersView, CheckersEvent> = {
  setup: () => {
    const state = initialState();
    if (!state) throw new Error('checkers setup failed');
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
      : legalMoves(state.board, state.turn).map((path) => ({ type: 'move' as const, path })),
};
