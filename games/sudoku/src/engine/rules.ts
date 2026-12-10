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
 * Sudoku. The puzzle is generated from the session seed: a random complete grid (backtracking with
 * shuffled digits), then clues are removed in random order as long as the puzzle keeps exactly one
 * solution, until the difficulty's clue count is reached (or no further clue can be removed). Fill
 * every empty square so that each row, column and 3 × 3 box contains 1–9 once. Digits may be placed
 * and cleared freely; the game is won when the grid equals the unique solution. The solution is
 * never part of the view.
 */
export type SudokuConfig = { readonly clues: number };
export type SudokuAction =
  | { readonly type: 'place'; readonly cell: number; readonly digit: number }
  | { readonly type: 'clear'; readonly cell: number };

export const CLUE_LEVELS = [40, 32, 26] as const;

export interface SudokuState {
  readonly givens: readonly number[];
  readonly solution: readonly number[];
  readonly entries: readonly number[];
  readonly moves: number;
  readonly solved: boolean;
  readonly log: readonly LoggedAction<SudokuAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface SudokuView {
  readonly givens: readonly number[];
  readonly entries: readonly number[];
  /** Squares whose digit repeats in its row, column or box. */
  readonly conflicts: readonly number[];
  readonly filled: number;
  readonly moves: number;
  readonly solved: boolean;
}

export type SudokuEvent = GameEvent &
  (
    | { readonly type: 'digit.placed'; readonly data: { readonly cell: number; readonly digit: number } }
    | { readonly type: 'digit.cleared'; readonly data: { readonly cell: number } }
  );

export const RESULT_KEYS = { solved: 'sudoku.result.solved' } as const;
export const ERROR_CODES = {
  finished: 'sudoku.finished',
  given: 'sudoku.given',
  empty: 'sudoku.empty',
  same: 'sudoku.same',
} as const;

const rowOf = (cell: number) => Math.floor(cell / 9);
const colOf = (cell: number) => cell % 9;
const boxOf = (cell: number) => Math.floor(rowOf(cell) / 3) * 3 + Math.floor(colOf(cell) / 3);
/** The 20 squares that share a row, column or box with `cell`. */
export const PEERS: readonly (readonly number[])[] = Array.from({ length: 81 }, (_, cell) =>
  Array.from({ length: 81 }, (_, other) => other).filter(
    (other) =>
      other !== cell &&
      (rowOf(other) === rowOf(cell) || colOf(other) === colOf(cell) || boxOf(other) === boxOf(cell)),
  ),
);

const candidates = (grid: readonly number[], cell: number): number[] => {
  const used = new Set(PEERS[cell]?.map((peer) => grid[peer]) ?? []);
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => !used.has(digit));
};

/** Counts solutions up to `limit` (most-constrained square first). */
export function countSolutions(grid: readonly number[], limit = 2): number {
  const work = [...grid];
  let count = 0;
  const search = (): void => {
    if (count >= limit) return;
    let best = -1;
    let bestOptions: number[] = [];
    for (let cell = 0; cell < 81; cell += 1) {
      if (work[cell] !== 0) continue;
      const options = candidates(work, cell);
      if (options.length === 0) return;
      if (best < 0 || options.length < bestOptions.length) {
        best = cell;
        bestOptions = options;
        if (options.length === 1) break;
      }
    }
    if (best < 0) {
      count += 1;
      return;
    }
    for (const digit of bestOptions) {
      work[best] = digit;
      search();
      work[best] = 0;
      if (count >= limit) return;
    }
  };
  search();
  return count;
}

function shuffled<T>(items: readonly T[], rng: RngState): { items: T[]; rng: RngState } {
  const result = [...items];
  let state = rng;
  for (let index = result.length - 1; index > 0; index -= 1) {
    const [pick, next] = nextInt(state, index + 1);
    state = next;
    const swap = result[index] as T;
    result[index] = result[pick] as T;
    result[pick] = swap;
  }
  return { items: result, rng: state };
}

export function generate(origin: RngState, clues: number): { givens: number[]; solution: number[] } {
  let rng = origin;
  const grid = Array.from({ length: 81 }, () => 0);
  const fill = (cell: number): boolean => {
    if (cell === 81) return true;
    const order = shuffled(candidates(grid, cell), rng);
    rng = order.rng;
    for (const digit of order.items) {
      grid[cell] = digit;
      if (fill(cell + 1)) return true;
    }
    grid[cell] = 0;
    return false;
  };
  fill(0);
  const solution = [...grid];
  const order = shuffled(
    Array.from({ length: 81 }, (_, cell) => cell),
    rng,
  );
  const givens = [...solution];
  let remaining = 81;
  for (const cell of order.items) {
    if (remaining <= clues) break;
    const keep = givens[cell] ?? 0;
    givens[cell] = 0;
    if (countSolutions(givens) === 1) remaining -= 1;
    else givens[cell] = keep;
  }
  return { givens, solution };
}

export function initialState(setup: JsonValue = null, origin: RngState | null = null): SudokuState | null {
  if (origin === null || typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const clues = (setup as Readonly<Record<string, JsonValue>>)['clues'];
  if (typeof clues !== 'number' || !(CLUE_LEVELS as readonly number[]).includes(clues)) return null;
  const { givens, solution } = generate(origin, clues);
  return {
    givens,
    solution,
    entries: [...givens],
    moves: 0,
    solved: false,
    log: [],
    setup: { clues },
    origin,
  };
}

export function validate(state: SudokuState, action: SudokuAction, actor: SeatIndex): Validation {
  if (state.solved || actor !== 0) return { ok: false, code: ERROR_CODES.finished };
  if ((state.givens[action.cell] ?? 0) !== 0) return { ok: false, code: ERROR_CODES.given };
  if (action.type === 'clear')
    return (state.entries[action.cell] ?? 0) === 0 ? { ok: false, code: ERROR_CODES.empty } : { ok: true };
  return state.entries[action.cell] === action.digit ? { ok: false, code: ERROR_CODES.same } : { ok: true };
}

export function play(
  state: SudokuState,
  action: SudokuAction,
): { state: SudokuState; events: SudokuEvent[] } {
  const entries = [...state.entries];
  entries[action.cell] = action.type === 'place' ? action.digit : 0;
  const solved = entries.every((digit, cell) => digit === state.solution[cell]);
  return {
    state: { ...state, entries, solved, moves: state.moves + 1, log: [...state.log, { seat: 0, action }] },
    events: [
      action.type === 'place'
        ? { type: 'digit.placed', data: { cell: action.cell, digit: action.digit } }
        : { type: 'digit.cleared', data: { cell: action.cell } },
    ],
  };
}

export const replayStep = (state: SudokuState, seat: number, action: SudokuAction): SudokuState | null =>
  validate(state, action, seat).ok ? play(state, action).state : null;

export function conflictsOf(entries: readonly number[]): number[] {
  return entries.flatMap((digit, cell) =>
    digit !== 0 && (PEERS[cell] ?? []).some((peer) => entries[peer] === digit) ? [cell] : [],
  );
}

export function viewOf(state: SudokuState, _viewer: Viewer): SudokuView {
  return {
    givens: state.givens,
    entries: state.entries,
    conflicts: conflictsOf(state.entries),
    filled: state.entries.filter((digit) => digit !== 0).length,
    moves: state.moves,
    solved: state.solved,
  };
}

function status(state: SudokuState): GameStatus {
  if (!state.solved) return { phase: 'ongoing' };
  return {
    phase: 'finished',
    result: soloResult(true, RESULT_KEYS.solved, {
      stats: { moves: state.moves, clues: state.givens.filter(Boolean).length },
    }),
  };
}

export const rules: GameRules<SudokuConfig, SudokuState, SudokuAction, SudokuView, SudokuEvent> = {
  setup: ({ seed, config }) => {
    const state = initialState({ clues: config.clues }, rngOrigin(seed));
    if (!state) throw new Error('sudoku setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (state.solved ? [] : [0]),
  validate,
  apply: (state, action) => play(state, action),
  view: viewOf,
  status,
  /**
   * Solving moves only (the correct digit for an empty or wrong square). Any digit is legal to
   * place; this list is used by tests and could drive hints. It is never sent to clients.
   */
  legalActions: (state, actor) =>
    state.solved || actor !== 0
      ? []
      : state.entries.flatMap((digit, cell) =>
          digit !== state.solution[cell]
            ? [{ type: 'place' as const, cell, digit: state.solution[cell] ?? 1 }]
            : [],
        ),
};
