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
 * Dots and Boxes: players take turns drawing one line between neighbouring dots. Completing the
 * fourth side of a box claims it and the same player draws again. When all lines are drawn, the
 * player with more boxes wins.
 */
export type Seat = 0 | 1;
export interface DotsAndBoxesConfig {
  readonly rows: number;
  readonly columns: number;
}
export type DotsAndBoxesAction = { readonly type: 'line'; readonly line: number };

export interface DotsAndBoxesState {
  readonly rows: number;
  readonly columns: number;
  readonly lines: readonly boolean[];
  /** Owner per box: -1 unclaimed, otherwise the seat. */
  readonly boxes: readonly number[];
  readonly turn: Seat;
  readonly log: readonly LoggedAction<DotsAndBoxesAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface DotsAndBoxesView {
  readonly rows: number;
  readonly columns: number;
  readonly lines: readonly boolean[];
  readonly boxes: readonly number[];
  readonly turn: Seat;
  readonly scores: readonly [number, number];
  readonly over: boolean;
  readonly lastLine: number | null;
}

export type DotsAndBoxesEvent = GameEvent & {
  readonly type: 'line.drawn';
  readonly data: { readonly seat: Seat; readonly line: number; readonly claimed: readonly number[] };
};

export const RESULT_KEYS = {
  boxes: 'dots-and-boxes.result.boxes',
  draw: 'dots-and-boxes.result.draw',
} as const;
export const ERROR_CODES = {
  finished: 'dots-and-boxes.finished',
  notYourTurn: 'dots-and-boxes.not-your-turn',
  taken: 'dots-and-boxes.taken',
  noLine: 'dots-and-boxes.no-line',
} as const;

export const horizontalCount = (rows: number, columns: number): number => (rows + 1) * columns;
export const lineCount = (rows: number, columns: number): number =>
  horizontalCount(rows, columns) + rows * (columns + 1);

/** The four line indices around box (row, column): top, bottom, left, right. */
export function boxLines(
  rows: number,
  columns: number,
  box: number,
): readonly [number, number, number, number] {
  const row = Math.floor(box / columns);
  const column = box % columns;
  const h = horizontalCount(rows, columns);
  return [
    row * columns + column,
    (row + 1) * columns + column,
    h + row * (columns + 1) + column,
    h + row * (columns + 1) + column + 1,
  ];
}

/** Boxes that border `line` (one or two). */
export function boxesOf(rows: number, columns: number, line: number): number[] {
  const h = horizontalCount(rows, columns);
  if (line < h) {
    const row = Math.floor(line / columns);
    const column = line % columns;
    return [row - 1, row].filter((r) => r >= 0 && r < rows).map((r) => r * columns + column);
  }
  const v = line - h;
  const row = Math.floor(v / (columns + 1));
  const column = v % (columns + 1);
  return [column - 1, column].filter((c) => c >= 0 && c < columns).map((c) => row * columns + c);
}

export const sidesDrawn = (
  state: { rows: number; columns: number; lines: readonly boolean[] },
  box: number,
): number => boxLines(state.rows, state.columns, box).filter((line) => state.lines[line]).length;

const isSize = (value: JsonValue): value is { rows: number; columns: number } => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const { rows, columns } = value as Readonly<Record<string, JsonValue>>;
  return (
    typeof rows === 'number' &&
    Number.isInteger(rows) &&
    rows >= 2 &&
    rows <= 6 &&
    typeof columns === 'number' &&
    Number.isInteger(columns) &&
    columns >= 2 &&
    columns <= 6
  );
};

export function initialState(
  setup: JsonValue = { rows: 4, columns: 4 },
  _origin: RngState | null = null,
): DotsAndBoxesState | null {
  if (!isSize(setup)) return null;
  const { rows, columns } = setup;
  return {
    rows,
    columns,
    lines: Array<boolean>(lineCount(rows, columns)).fill(false),
    boxes: Array<number>(rows * columns).fill(-1),
    turn: 0,
    log: [],
    setup: { rows, columns },
    origin: null,
  };
}

export const isOver = (state: DotsAndBoxesState): boolean => state.lines.every(Boolean);

export function validate(state: DotsAndBoxesState, action: DotsAndBoxesAction, actor: number): Validation {
  if (isOver(state)) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.line >= state.lines.length) return { ok: false, code: ERROR_CODES.noLine };
  if (state.lines[action.line]) return { ok: false, code: ERROR_CODES.taken };
  return { ok: true };
}

export function play(
  state: DotsAndBoxesState,
  action: DotsAndBoxesAction,
): { state: DotsAndBoxesState; events: DotsAndBoxesEvent[] } {
  const seat = state.turn;
  const lines = state.lines.map((drawn, index) => drawn || index === action.line);
  const boxes = [...state.boxes];
  const claimed: number[] = [];
  for (const box of boxesOf(state.rows, state.columns, action.line)) {
    if (boxes[box] === -1 && boxLines(state.rows, state.columns, box).every((line) => lines[line])) {
      boxes[box] = seat;
      claimed.push(box);
    }
  }
  return {
    state: {
      ...state,
      lines,
      boxes,
      turn: claimed.length > 0 ? seat : seat === 0 ? 1 : 0,
      log: [...state.log, { seat, action }],
    },
    events: [{ type: 'line.drawn', data: { seat, line: action.line, claimed } }],
  };
}

export const replayStep = (
  state: DotsAndBoxesState,
  seat: number,
  action: DotsAndBoxesAction,
): DotsAndBoxesState | null => (validate(state, action, seat).ok ? play(state, action).state : null);

export const scores = (boxes: readonly number[]): readonly [number, number] => [
  boxes.filter((owner) => owner === 0).length,
  boxes.filter((owner) => owner === 1).length,
];

export const viewOf = (state: DotsAndBoxesState): DotsAndBoxesView => ({
  rows: state.rows,
  columns: state.columns,
  lines: state.lines,
  boxes: state.boxes,
  turn: state.turn,
  scores: scores(state.boxes),
  over: isOver(state),
  lastLine: state.log.at(-1)?.action.line ?? null,
});

function status(state: DotsAndBoxesState): GameStatus {
  if (!isOver(state)) return { phase: 'ongoing' };
  const [a, b] = scores(state.boxes);
  return { phase: 'finished', result: scoreResult([a, b], a === b ? RESULT_KEYS.draw : RESULT_KEYS.boxes) };
}

export const rules: GameRules<
  DotsAndBoxesConfig,
  DotsAndBoxesState,
  DotsAndBoxesAction,
  DotsAndBoxesView,
  DotsAndBoxesEvent
> = {
  setup: ({ config }) => {
    const state = initialState({ rows: config.rows, columns: config.columns });
    if (!state) throw new Error('dots-and-boxes setup failed');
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
      : state.lines.flatMap((drawn, line) => (drawn ? [] : [{ type: 'line' as const, line }])),
};
