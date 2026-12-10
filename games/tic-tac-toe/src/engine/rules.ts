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

export type Seat = 0 | 1;
/** 0 empty, 1 = X (seat 0), 2 = O (seat 1). */
export type Cell = 0 | 1 | 2;
export type TicTacToeConfig = Readonly<Record<string, never>>;
export type TicTacToeAction = { readonly type: 'mark'; readonly cell: number };

export interface TicTacToeState {
  readonly board: readonly Cell[];
  readonly turn: Seat;
  readonly winner: Seat | null;
  readonly line: readonly number[] | null;
  readonly draw: boolean;
  readonly log: readonly LoggedAction<TicTacToeAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface TicTacToeView {
  readonly board: readonly Cell[];
  readonly turn: Seat;
  readonly winner: Seat | null;
  readonly line: readonly number[] | null;
  readonly draw: boolean;
  readonly lastCell: number | null;
}

export type TicTacToeEvent = GameEvent &
  (
    | { readonly type: 'mark.placed'; readonly data: { readonly seat: Seat; readonly cell: number } }
    | { readonly type: 'game.won'; readonly data: { readonly seat: Seat; readonly line: readonly number[] } }
    | { readonly type: 'game.drawn' }
  );

export const LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export const RESULT_KEYS = { line: 'tic-tac-toe.result.line', draw: 'tic-tac-toe.result.draw' } as const;
export const ERROR_CODES = {
  finished: 'tic-tac-toe.finished',
  notYourTurn: 'tic-tac-toe.not-your-turn',
  occupied: 'tic-tac-toe.occupied',
} as const;

export const initialState = (
  setup: JsonValue = null,
  _origin: RngState | null = null,
): TicTacToeState | null =>
  setup === null
    ? {
        board: Array<Cell>(9).fill(0),
        turn: 0,
        winner: null,
        line: null,
        draw: false,
        log: [],
        setup: null,
        origin: null,
      }
    : null;

/** The completed line on `board`, if any. */
export function lineOf(board: readonly Cell[]): readonly number[] | null {
  for (const line of LINES) {
    const [a, b, c] = line;
    const mark = board[a];
    if (mark !== 0 && mark === board[b] && mark === board[c]) return line;
  }
  return null;
}

export function validate(state: TicTacToeState, action: TicTacToeAction, actor: number): Validation {
  if (state.winner !== null || state.draw) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (state.board[action.cell] !== 0)
    return { ok: false, code: ERROR_CODES.occupied, params: { cell: action.cell } };
  return { ok: true };
}

export function play(
  state: TicTacToeState,
  action: TicTacToeAction,
): { state: TicTacToeState; events: TicTacToeEvent[] } {
  const seat = state.turn;
  const board = state.board.map((cell, index) => (index === action.cell ? ((seat + 1) as Cell) : cell));
  const line = lineOf(board);
  const draw = line === null && board.every((cell) => cell !== 0);
  const events: TicTacToeEvent[] = [{ type: 'mark.placed', data: { seat, cell: action.cell } }];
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

export const replayStep = (
  state: TicTacToeState,
  seat: number,
  action: TicTacToeAction,
): TicTacToeState | null => (validate(state, action, seat).ok ? play(state, action).state : null);

export const isOver = (state: TicTacToeState): boolean => state.winner !== null || state.draw;

export function viewOf(state: TicTacToeState): TicTacToeView {
  return {
    board: state.board,
    turn: state.turn,
    winner: state.winner,
    line: state.line,
    draw: state.draw,
    lastCell: state.log.at(-1)?.action.cell ?? null,
  };
}

function status(state: TicTacToeState): GameStatus {
  const stats = { moves: state.log.length };
  if (state.winner !== null)
    return { phase: 'finished', result: winResult(state.winner, 2, RESULT_KEYS.line, stats) };
  if (state.draw) return { phase: 'finished', result: drawResult(2, RESULT_KEYS.draw, stats) };
  return { phase: 'ongoing' };
}

export const rules: GameRules<
  TicTacToeConfig,
  TicTacToeState,
  TicTacToeAction,
  TicTacToeView,
  TicTacToeEvent
> = {
  setup: () => {
    const state = initialState();
    if (!state) throw new Error('tic-tac-toe setup failed');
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
      : state.board.flatMap((cell, index) => (cell === 0 ? [{ type: 'mark' as const, cell: index }] : [])),
};
