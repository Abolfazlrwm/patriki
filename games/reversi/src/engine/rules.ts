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
 * Reversi with Othello rules: 8×8, four discs in the centre, dark (seat 0) first. A move must
 * outflank at least one opposing line; outflanked discs flip. A player without a legal move passes
 * automatically; the game ends when neither player can move and the player with more discs wins.
 */
export const SIZE = 8;
export type Seat = 0 | 1;
/** 0 empty, 1 dark (seat 0), 2 light (seat 1). */
export type Disc = 0 | 1 | 2;
export type ReversiConfig = Readonly<Record<string, never>>;
export type ReversiAction = { readonly type: 'place'; readonly cell: number };

export interface ReversiState {
  readonly board: readonly Disc[];
  readonly turn: Seat;
  readonly over: boolean;
  readonly log: readonly LoggedAction<ReversiAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface ReversiView {
  readonly board: readonly Disc[];
  readonly turn: Seat;
  readonly over: boolean;
  readonly counts: readonly [number, number];
  readonly legal: readonly number[];
  readonly lastCell: number | null;
  readonly flipped: readonly number[];
}

export type ReversiEvent = GameEvent &
  (
    | {
        readonly type: 'disc.placed';
        readonly data: { readonly seat: Seat; readonly cell: number; readonly flipped: readonly number[] };
      }
    | { readonly type: 'turn.passed'; readonly data: { readonly seat: Seat } }
    | { readonly type: 'game.over'; readonly data: { readonly counts: readonly [number, number] } }
  );

export const RESULT_KEYS = { discs: 'reversi.result.discs', draw: 'reversi.result.draw' } as const;
export const ERROR_CODES = {
  finished: 'reversi.finished',
  notYourTurn: 'reversi.not-your-turn',
  illegal: 'reversi.illegal',
} as const;

const DIRECTIONS = [-9, -8, -7, -1, 1, 7, 8, 9] as const;

/** Discs that `mover` would flip by playing `cell` (empty when the move is illegal). */
export function flipsFor(board: readonly Disc[], cell: number, mover: 1 | 2): number[] {
  if (board[cell] !== 0) return [];
  const opponent = mover === 1 ? 2 : 1;
  const flips: number[] = [];
  const row = Math.floor(cell / SIZE);
  const column = cell % SIZE;
  for (const step of DIRECTIONS) {
    const dRow = Math.round(step / SIZE);
    const dColumn = step - dRow * SIZE;
    const line: number[] = [];
    let r = row + dRow;
    let c = column + dColumn;
    while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === opponent) {
      line.push(r * SIZE + c);
      r += dRow;
      c += dColumn;
    }
    if (line.length > 0 && r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === mover)
      flips.push(...line);
  }
  return flips;
}

export function legalCells(board: readonly Disc[], mover: 1 | 2): number[] {
  const cells: number[] = [];
  for (let cell = 0; cell < SIZE * SIZE; cell += 1)
    if (flipsFor(board, cell, mover).length > 0) cells.push(cell);
  return cells;
}

export const counts = (board: readonly Disc[]): readonly [number, number] => [
  board.filter((disc) => disc === 1).length,
  board.filter((disc) => disc === 2).length,
];

export function initialState(setup: JsonValue = null, _origin: RngState | null = null): ReversiState | null {
  if (setup !== null) return null;
  const board = Array<Disc>(SIZE * SIZE).fill(0);
  board[27] = 2;
  board[28] = 1;
  board[35] = 1;
  board[36] = 2;
  return { board, turn: 0, over: false, log: [], setup: null, origin: null };
}

export function validate(state: ReversiState, action: ReversiAction, actor: number): Validation {
  if (state.over) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (flipsFor(state.board, action.cell, state.turn === 0 ? 1 : 2).length === 0)
    return { ok: false, code: ERROR_CODES.illegal, params: { cell: action.cell } };
  return { ok: true };
}

export function play(
  state: ReversiState,
  action: ReversiAction,
): { state: ReversiState; events: ReversiEvent[] } {
  const seat = state.turn;
  const mover: 1 | 2 = seat === 0 ? 1 : 2;
  const flipped = flipsFor(state.board, action.cell, mover);
  const board = [...state.board];
  board[action.cell] = mover;
  for (const cell of flipped) board[cell] = mover;
  const events: ReversiEvent[] = [{ type: 'disc.placed', data: { seat, cell: action.cell, flipped } }];
  const other: Seat = seat === 0 ? 1 : 0;
  let turn: Seat = other;
  let over = false;
  if (legalCells(board, other === 0 ? 1 : 2).length === 0) {
    if (legalCells(board, mover).length === 0) over = true;
    else {
      events.push({ type: 'turn.passed', data: { seat: other } });
      turn = seat;
    }
  }
  if (over) events.push({ type: 'game.over', data: { counts: counts(board) } });
  return { state: { ...state, board, turn, over, log: [...state.log, { seat, action }] }, events };
}

export const replayStep = (state: ReversiState, seat: number, action: ReversiAction): ReversiState | null =>
  validate(state, action, seat).ok ? play(state, action).state : null;

export function viewOf(state: ReversiState): ReversiView {
  const last = state.log.at(-1);
  return {
    board: state.board,
    turn: state.turn,
    over: state.over,
    counts: counts(state.board),
    legal: state.over ? [] : legalCells(state.board, state.turn === 0 ? 1 : 2),
    lastCell: last?.action.cell ?? null,
    flipped: [],
  };
}

function status(state: ReversiState): GameStatus {
  if (!state.over) return { phase: 'ongoing' };
  const [dark, light] = counts(state.board);
  const result = scoreResult([dark, light], dark === light ? RESULT_KEYS.draw : RESULT_KEYS.discs, {
    stats: { moves: state.log.length },
  });
  return { phase: 'finished', result };
}

export const rules: GameRules<ReversiConfig, ReversiState, ReversiAction, ReversiView, ReversiEvent> = {
  setup: () => {
    const state = initialState();
    if (!state) throw new Error('reversi setup failed');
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
      : legalCells(state.board, state.turn === 0 ? 1 : 2).map((cell) => ({ type: 'place' as const, cell })),
};
