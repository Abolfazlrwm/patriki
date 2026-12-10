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
import { CELLS, SIZE } from './board.js';

export { CELLS, SIZE };

/** Freestyle Gomoku: 15×15, black (seat 0) first, five or more in a line wins. */
export const WIN_LENGTH = 5;
export const DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export type Seat = 0 | 1;
/** 0 empty, 1 black (seat 0), 2 white (seat 1). */
export type Stone = 0 | 1 | 2;
export type GomokuConfig = Readonly<Record<string, never>>;
export type GomokuAction = { readonly type: 'place'; readonly cell: number };

export interface GomokuState {
  readonly board: readonly Stone[];
  readonly turn: Seat;
  readonly winner: Seat | null;
  readonly line: readonly number[] | null;
  readonly draw: boolean;
  readonly log: readonly LoggedAction<GomokuAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface GomokuView {
  readonly size: number;
  readonly board: readonly Stone[];
  readonly turn: Seat;
  readonly winner: Seat | null;
  readonly line: readonly number[] | null;
  readonly draw: boolean;
  readonly lastCell: number | null;
  readonly moveCount: number;
}

export type GomokuEvent = GameEvent &
  (
    | { readonly type: 'stone.placed'; readonly data: { readonly seat: Seat; readonly cell: number } }
    | { readonly type: 'game.won'; readonly data: { readonly seat: Seat; readonly line: readonly number[] } }
    | { readonly type: 'game.drawn' }
  );

export const RESULT_KEYS = { five: 'gomoku.result.five', full: 'gomoku.result.full' } as const;
export const ERROR_CODES = {
  finished: 'gomoku.finished',
  notYourTurn: 'gomoku.not-your-turn',
  occupied: 'gomoku.occupied',
} as const;

export const initialState = (setup: JsonValue = null, _origin: RngState | null = null): GomokuState | null =>
  setup === null
    ? {
        board: Array<Stone>(CELLS).fill(0),
        turn: 0,
        winner: null,
        line: null,
        draw: false,
        log: [],
        setup: null,
        origin: null,
      }
    : null;

/** The line of five or more through `cell` for the stone on it, if any. */
export function lineThrough(board: readonly Stone[], cell: number): readonly number[] | null {
  const stone = board[cell];
  if (!stone) return null;
  const row = Math.floor(cell / SIZE);
  const column = cell % SIZE;
  for (const [dRow, dColumn] of DIRECTIONS) {
    const line = [cell];
    for (const sign of [-1, 1]) {
      let r = row + sign * dRow;
      let c = column + sign * dColumn;
      while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === stone) {
        line.push(r * SIZE + c);
        r += sign * dRow;
        c += sign * dColumn;
      }
    }
    if (line.length >= WIN_LENGTH) return line.sort((a, b) => a - b);
  }
  return null;
}

export const isOver = (state: GomokuState): boolean => state.winner !== null || state.draw;

export function validate(state: GomokuState, action: GomokuAction, actor: number): Validation {
  if (isOver(state)) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (state.board[action.cell] !== 0) return { ok: false, code: ERROR_CODES.occupied };
  return { ok: true };
}

export function play(
  state: GomokuState,
  action: GomokuAction,
): { state: GomokuState; events: GomokuEvent[] } {
  const seat = state.turn;
  const board = [...state.board];
  board[action.cell] = (seat + 1) as Stone;
  const line = lineThrough(board, action.cell);
  const draw = line === null && state.log.length + 1 === CELLS;
  const events: GomokuEvent[] = [{ type: 'stone.placed', data: { seat, cell: action.cell } }];
  if (line) events.push({ type: 'game.won', data: { seat, line } });
  else if (draw) events.push({ type: 'game.drawn' });
  return {
    state: {
      ...state,
      board,
      turn: seat === 0 ? 1 : 0,
      winner: line ? seat : null,
      line,
      draw,
      log: [...state.log, { seat, action }],
    },
    events,
  };
}

export const replayStep = (state: GomokuState, seat: number, action: GomokuAction): GomokuState | null =>
  validate(state, action, seat).ok ? play(state, action).state : null;

export function viewOf(state: GomokuState): GomokuView {
  return {
    size: SIZE,
    board: state.board,
    turn: state.turn,
    winner: state.winner,
    line: state.line,
    draw: state.draw,
    lastCell: state.log.at(-1)?.action.cell ?? null,
    moveCount: state.log.length,
  };
}

function status(state: GomokuState): GameStatus {
  const stats = { moves: state.log.length };
  if (state.winner !== null)
    return { phase: 'finished', result: winResult(state.winner, 2, RESULT_KEYS.five, stats) };
  if (state.draw) return { phase: 'finished', result: drawResult(2, RESULT_KEYS.full, stats) };
  return { phase: 'ongoing' };
}

export const rules: GameRules<GomokuConfig, GomokuState, GomokuAction, GomokuView, GomokuEvent> = {
  setup: () => {
    const state = initialState();
    if (!state) throw new Error('gomoku setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (isOver(state) ? [] : [state.turn]),
  validate: (state, action, actor) => validate(state, action, actor),
  apply: (state, action) => play(state, action),
  view: viewOf,
  status,
  legalActions: (state, actor) =>
    isOver(state) || actor !== state.turn
      ? []
      : state.board.flatMap((stone, cell) => (stone === 0 ? [{ type: 'place' as const, cell }] : [])),
};
