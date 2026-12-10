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
 * Minesweeper. Mines are placed on the first reveal, never on that square or its neighbours, using
 * the session RNG. Revealing a square with no adjacent mines opens its whole empty region. Flags mark
 * suspected mines (a flagged square cannot be revealed). Revealing a number whose flagged neighbours
 * match it ("chording") opens its other neighbours. Revealing every safe square wins; revealing a
 * mine loses. The view never contains the position of a hidden mine.
 */
export type MinesweeperConfig = { readonly rows: number; readonly columns: number; readonly mines: number };
export type MinesweeperAction =
  | { readonly type: 'reveal'; readonly cell: number }
  | { readonly type: 'flag'; readonly cell: number }
  | { readonly type: 'chord'; readonly cell: number };

/** View cell codes. */
export const HIDDEN = -1;
export const FLAG = -2;
export const MINE = 9;
export const EXPLODED = 10;
export const WRONG_FLAG = 11;

export interface MinesweeperState {
  readonly rows: number;
  readonly columns: number;
  readonly mineCount: number;
  /** Null until the first reveal. */
  readonly mines: readonly number[] | null;
  readonly revealed: readonly boolean[];
  readonly flags: readonly boolean[];
  readonly phase: 'playing' | 'won' | 'lost';
  readonly exploded: number | null;
  readonly moves: number;
  readonly log: readonly LoggedAction<MinesweeperAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface MinesweeperView {
  readonly rows: number;
  readonly columns: number;
  readonly mines: number;
  /** HIDDEN, FLAG, 0–8, or after the game MINE, EXPLODED or WRONG_FLAG. */
  readonly cells: readonly number[];
  readonly flagsLeft: number;
  readonly safeLeft: number;
  readonly phase: 'playing' | 'won' | 'lost';
  readonly moves: number;
}

export type MinesweeperEvent = GameEvent &
  (
    | { readonly type: 'cells.revealed'; readonly data: { readonly count: number } }
    | { readonly type: 'flag.toggled'; readonly data: { readonly cell: number; readonly flagged: boolean } }
    | { readonly type: 'mine.hit'; readonly data: { readonly cell: number } }
  );

export const RESULT_KEYS = {
  cleared: 'minesweeper.result.cleared',
  exploded: 'minesweeper.result.exploded',
} as const;
export const ERROR_CODES = {
  finished: 'minesweeper.finished',
  revealed: 'minesweeper.already-revealed',
  flagged: 'minesweeper.flagged',
  chord: 'minesweeper.cannot-chord',
  bad: 'minesweeper.bad-cell',
} as const;

export function neighbours(rows: number, columns: number, cell: number): number[] {
  const row = Math.floor(cell / columns);
  const column = cell % columns;
  const result: number[] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = column + dc;
      if (r >= 0 && r < rows && c >= 0 && c < columns) result.push(r * columns + c);
    }
  }
  return result;
}

const validSetup = (rows: number, columns: number, mines: number) =>
  Number.isInteger(rows) &&
  Number.isInteger(columns) &&
  Number.isInteger(mines) &&
  rows >= 5 &&
  rows <= 24 &&
  columns >= 5 &&
  columns <= 30 &&
  mines >= 1 &&
  mines <= rows * columns - 9;

export function initialState(
  setup: JsonValue = null,
  origin: RngState | null = null,
): MinesweeperState | null {
  if (origin === null || typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const { rows, columns, mines } = setup as Readonly<Record<string, JsonValue>>;
  if (
    typeof rows !== 'number' ||
    typeof columns !== 'number' ||
    typeof mines !== 'number' ||
    !validSetup(rows, columns, mines)
  )
    return null;
  const size = rows * columns;
  return {
    rows,
    columns,
    mineCount: mines,
    mines: null,
    revealed: Array.from({ length: size }, () => false),
    flags: Array.from({ length: size }, () => false),
    phase: 'playing',
    exploded: null,
    moves: 0,
    log: [],
    setup: { rows, columns, mines },
    origin,
  };
}

/** Places mines away from the first revealed square (and its neighbours). */
function placeMines(state: MinesweeperState, first: number): number[] {
  const forbidden = new Set([first, ...neighbours(state.rows, state.columns, first)]);
  const candidates = state.revealed.map((_, cell) => cell).filter((cell) => !forbidden.has(cell));
  let rng = state.origin ?? rngOrigin('0'.repeat(64));
  for (let index = candidates.length - 1; index > 0; index -= 1) {
    const [pick, next] = nextInt(rng, index + 1);
    rng = next;
    const swap = candidates[index] ?? 0;
    candidates[index] = candidates[pick] ?? 0;
    candidates[pick] = swap;
  }
  return candidates.slice(0, state.mineCount).sort((a, b) => a - b);
}

export const adjacentMines = (
  state: Pick<MinesweeperState, 'rows' | 'columns'>,
  mines: ReadonlySet<number>,
  cell: number,
) => neighbours(state.rows, state.columns, cell).filter((n) => mines.has(n)).length;

const inRange = (state: MinesweeperState, cell: number) =>
  Number.isInteger(cell) && cell >= 0 && cell < state.rows * state.columns;

export function validate(state: MinesweeperState, action: MinesweeperAction, actor: SeatIndex): Validation {
  if (state.phase !== 'playing' || actor !== 0) return { ok: false, code: ERROR_CODES.finished };
  if (!inRange(state, action.cell)) return { ok: false, code: ERROR_CODES.bad };
  if (action.type === 'flag')
    return state.revealed[action.cell] ? { ok: false, code: ERROR_CODES.revealed } : { ok: true };
  if (action.type === 'reveal') {
    if (state.revealed[action.cell]) return { ok: false, code: ERROR_CODES.revealed };
    return state.flags[action.cell] ? { ok: false, code: ERROR_CODES.flagged } : { ok: true };
  }
  if (!state.revealed[action.cell] || !state.mines) return { ok: false, code: ERROR_CODES.chord };
  const mines = new Set(state.mines);
  const around = neighbours(state.rows, state.columns, action.cell);
  const flagged = around.filter((n) => state.flags[n]).length;
  const closed = around.filter((n) => !state.revealed[n] && !state.flags[n]).length;
  return flagged === adjacentMines(state, mines, action.cell) && closed > 0
    ? { ok: true }
    : { ok: false, code: ERROR_CODES.chord };
}

/** Opens squares (flood-filling empty regions); returns the new revealed array and a hit mine, if any. */
function open(
  state: MinesweeperState,
  mines: ReadonlySet<number>,
  cells: readonly number[],
): { revealed: boolean[]; hit: number | null; count: number } {
  const revealed = [...state.revealed];
  const stack = [...cells];
  let hit: number | null = null;
  let count = 0;
  while (stack.length > 0) {
    const cell = stack.pop() ?? 0;
    if (revealed[cell] || state.flags[cell]) continue;
    revealed[cell] = true;
    count += 1;
    if (mines.has(cell)) {
      hit = hit ?? cell;
      continue;
    }
    if (adjacentMines(state, mines, cell) === 0) stack.push(...neighbours(state.rows, state.columns, cell));
  }
  return { revealed, hit, count };
}

export function play(
  state: MinesweeperState,
  action: MinesweeperAction,
): { state: MinesweeperState; events: MinesweeperEvent[] } {
  const log = [...state.log, { seat: 0, action }];
  if (action.type === 'flag') {
    const flags = [...state.flags];
    flags[action.cell] = !flags[action.cell];
    return {
      state: { ...state, flags, log },
      events: [{ type: 'flag.toggled', data: { cell: action.cell, flagged: flags[action.cell] ?? false } }],
    };
  }
  const minesList = state.mines ?? placeMines(state, action.cell);
  const mines = new Set(minesList);
  const targets =
    action.type === 'reveal'
      ? [action.cell]
      : neighbours(state.rows, state.columns, action.cell).filter(
          (n) => !state.revealed[n] && !state.flags[n],
        );
  const opened = open({ ...state, mines: minesList }, mines, targets);
  const safeLeft = opened.revealed.filter((shown, cell) => !shown && !mines.has(cell)).length;
  const phase = opened.hit !== null ? 'lost' : safeLeft === 0 ? 'won' : 'playing';
  const events: MinesweeperEvent[] = [{ type: 'cells.revealed', data: { count: opened.count } }];
  if (opened.hit !== null) events.push({ type: 'mine.hit', data: { cell: opened.hit } });
  return {
    state: {
      ...state,
      mines: minesList,
      revealed: opened.revealed,
      phase,
      exploded: opened.hit,
      moves: state.moves + 1,
      log,
    },
    events,
  };
}

export const replayStep = (
  state: MinesweeperState,
  seat: number,
  action: MinesweeperAction,
): MinesweeperState | null => (validate(state, action, seat).ok ? play(state, action).state : null);

export function viewOf(state: MinesweeperState, _viewer: Viewer): MinesweeperView {
  const mines = new Set(state.mines ?? []);
  const over = state.phase !== 'playing';
  const cells = state.revealed.map((shown, cell) => {
    if (cell === state.exploded) return EXPLODED;
    if (shown) return mines.has(cell) ? MINE : adjacentMines(state, mines, cell);
    if (state.flags[cell]) return over && !mines.has(cell) ? WRONG_FLAG : FLAG;
    if (over && state.phase === 'lost' && mines.has(cell)) return MINE;
    return HIDDEN;
  });
  const flagged = state.flags.filter(Boolean).length;
  return {
    rows: state.rows,
    columns: state.columns,
    mines: state.mineCount,
    cells,
    flagsLeft: state.mineCount - flagged,
    safeLeft:
      state.revealed.filter((shown, cell) => !shown && !mines.has(cell)).length -
      (state.mines ? 0 : state.mineCount),
    phase: state.phase,
    moves: state.moves,
  };
}

function status(state: MinesweeperState): GameStatus {
  if (state.phase === 'playing') return { phase: 'ongoing' };
  const opened = state.revealed.filter(Boolean).length;
  return {
    phase: 'finished',
    result: soloResult(
      state.phase === 'won',
      state.phase === 'won' ? RESULT_KEYS.cleared : RESULT_KEYS.exploded,
      {
        score: opened,
        stats: { moves: state.moves, mines: state.mineCount },
      },
    ),
  };
}

export const rules: GameRules<
  MinesweeperConfig,
  MinesweeperState,
  MinesweeperAction,
  MinesweeperView,
  MinesweeperEvent
> = {
  setup: ({ seed, config }) => {
    const state = initialState(
      { rows: config.rows, columns: config.columns, mines: config.mines },
      rngOrigin(seed),
    );
    if (!state) throw new Error('minesweeper setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (state.phase === 'playing' ? [0] : []),
  validate,
  apply: (state, action) => play(state, action),
  view: viewOf,
  status,
  legalActions: (state, actor) => {
    if (state.phase !== 'playing' || actor !== 0) return [];
    const actions: MinesweeperAction[] = [];
    state.revealed.forEach((shown, cell) => {
      if (!shown && !state.flags[cell]) actions.push({ type: 'reveal', cell });
    });
    return actions;
  },
};
