import type { GameEvent, GameResult, GameRules, GameStatus, Validation, Viewer } from '@patriki/game-sdk';
import {
  COLUMNS,
  dropDisc,
  emptyBoard,
  isBoardFull,
  isColumn,
  landingRow,
  openColumns,
  ROWS,
  winningLineThrough,
} from './board.js';
import type { Cell, Seat } from './board.js';

/** connect-four has no options in v1; the empty object keeps the SDK config contract. */
export type ConnectFourConfig = Readonly<Record<string, never>>;

export interface ConnectFourState {
  readonly board: readonly Cell[];
  /** Columns played, in order. The board, turn and outcome are all derivable from it. */
  readonly moves: readonly number[];
  readonly turn: Seat;
  readonly winner: Seat | null;
  readonly winningLine: readonly number[] | null;
  readonly draw: boolean;
}

export type ConnectFourAction = { readonly type: 'drop'; readonly column: number };

/** No hidden information: every viewer sees the full board. */
export interface ConnectFourView {
  readonly columns: number;
  readonly rows: number;
  readonly board: readonly Cell[];
  readonly turn: Seat;
  readonly winner: Seat | null;
  readonly winningLine: readonly number[] | null;
  readonly draw: boolean;
  readonly lastMove: { readonly column: number; readonly row: number } | null;
  readonly moveCount: number;
}

export type ConnectFourEvent = GameEvent &
  (
    | {
        readonly type: 'disc.dropped';
        readonly data: { readonly seat: Seat; readonly column: number; readonly row: number };
      }
    | { readonly type: 'game.won'; readonly data: { readonly seat: Seat; readonly line: readonly number[] } }
    | { readonly type: 'game.drawn' }
  );

export const RESULT_KEYS = {
  fourInARow: 'connect-four.result.four-in-a-row',
  boardFull: 'connect-four.result.board-full',
} as const;

export const ERROR_CODES = {
  invalidColumn: 'connect-four.invalid-column',
  columnFull: 'connect-four.column-full',
  finished: 'connect-four.finished',
  notYourTurn: 'connect-four.not-your-turn',
} as const;

export const initialState = (): ConnectFourState => ({
  board: emptyBoard(),
  moves: [],
  turn: 0,
  winner: null,
  winningLine: null,
  draw: false,
});

/** Applies one validated move. Pure: returns a new state and the events that describe it. */
export function playColumn(
  state: ConnectFourState,
  column: number,
): { state: ConnectFourState; events: ConnectFourEvent[] } {
  const seat = state.turn;
  const { board, row } = dropDisc(state.board, column, seat);
  const line = winningLineThrough(board, row, column);
  const draw = line === null && isBoardFull(board);
  const events: ConnectFourEvent[] = [{ type: 'disc.dropped', data: { seat, column, row } }];
  if (line) events.push({ type: 'game.won', data: { seat, line } });
  else if (draw) events.push({ type: 'game.drawn' });
  return {
    state: {
      board,
      moves: [...state.moves, column],
      turn: seat === 0 ? 1 : 0,
      winner: line ? seat : null,
      winningLine: line,
      draw,
    },
    events,
  };
}

function validateDrop(state: ConnectFourState, action: ConnectFourAction, actor: number): Validation {
  if (state.winner !== null || state.draw) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (!isColumn(action.column))
    return { ok: false, code: ERROR_CODES.invalidColumn, params: { column: action.column } };
  if (landingRow(state.board, action.column) === -1) {
    return { ok: false, code: ERROR_CODES.columnFull, params: { column: action.column } };
  }
  return { ok: true };
}

function statusOf(state: ConnectFourState): GameStatus {
  if (state.winner !== null) {
    const result: GameResult = {
      outcome: 'decisive',
      placements: [
        { seat: 0, rank: state.winner === 0 ? 1 : 2 },
        { seat: 1, rank: state.winner === 1 ? 1 : 2 },
      ],
      reasonKey: RESULT_KEYS.fourInARow,
      stats: { moves: state.moves.length },
    };
    return { phase: 'finished', result };
  }
  if (state.draw) {
    return {
      phase: 'finished',
      result: {
        outcome: 'draw',
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 1 },
        ],
        reasonKey: RESULT_KEYS.boardFull,
        stats: { moves: state.moves.length },
      },
    };
  }
  return { phase: 'ongoing' };
}

export function viewOf(state: ConnectFourState, _viewer?: Viewer): ConnectFourView {
  const lastColumn = state.moves.at(-1);
  let lastMove: ConnectFourView['lastMove'] = null;
  if (lastColumn !== undefined) {
    let row = ROWS - 1;
    while (row > 0 && state.board[row * COLUMNS + lastColumn] === 0) row -= 1;
    lastMove = { column: lastColumn, row };
  }
  return {
    columns: COLUMNS,
    rows: ROWS,
    board: state.board,
    turn: state.turn,
    winner: state.winner,
    winningLine: state.winningLine,
    draw: state.draw,
    lastMove,
    moveCount: state.moves.length,
  };
}

export const rules: GameRules<
  ConnectFourConfig,
  ConnectFourState,
  ConnectFourAction,
  ConnectFourView,
  ConnectFourEvent
> = {
  setup: () => ({ state: initialState(), events: [] }),
  activeSeats: (state) => (state.winner === null && !state.draw ? [state.turn] : []),
  validate: (state, action, actor) => validateDrop(state, action, actor),
  apply: (state, action) => playColumn(state, action.column),
  view: (state, viewer) => viewOf(state, viewer),
  status: statusOf,
  legalActions: (state, actor) =>
    state.winner === null && !state.draw && actor === state.turn
      ? openColumns(state.board).map((column) => ({ type: 'drop' as const, column }))
      : [],
};
