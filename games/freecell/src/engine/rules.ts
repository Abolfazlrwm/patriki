import {
  cardRank,
  cardSuit,
  isRed,
  rngOrigin,
  shuffledDeck,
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
 * FreeCell solitaire. All 52 cards are dealt face up into eight columns (four of seven cards and
 * four of six). There are four free cells, each holding one card, and four foundations built up by
 * suit from ace to king. Columns are built down in alternating colours; an empty column accepts any
 * card. Only single cards really move, but a run can be moved at once when enough free cells and
 * empty columns could carry it: at most (free cells + 1) × 2^(empty columns) cards, not counting
 * the destination when it is an empty column. The game is won when all cards are on the
 * foundations; after 1,000 actions it ends unfinished. Score: 10 points per card on the foundations.
 */
export type FreecellConfig = Readonly<Record<string, never>>;
export type Pile = 'c0' | 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6' | 'c7' | 'r0' | 'r1' | 'r2' | 'r3';
export type Target = 'c0' | 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6' | 'c7' | 'r' | 'f';
export type FreecellAction =
  | { readonly type: 'move'; readonly from: Pile; readonly to: Target; readonly count: number }
  | { readonly type: 'auto' };

export const MAX_ACTIONS = 1000;
export const CASCADES = 8;
export const CELLS = 4;

export interface FreecellState {
  readonly cascades: readonly (readonly number[])[];
  readonly cells: readonly (number | null)[];
  readonly foundations: readonly number[];
  readonly moves: number;
  readonly log: readonly LoggedAction<FreecellAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface FreecellView {
  readonly cascades: readonly (readonly number[])[];
  readonly cells: readonly (number | null)[];
  readonly foundations: readonly number[];
  readonly moves: number;
  readonly score: number;
  /** Longest run that can be moved to a non-empty column right now. */
  readonly maxRun: number;
  readonly canAuto: boolean;
  readonly won: boolean;
  readonly over: boolean;
}

export type FreecellEvent = GameEvent &
  (
    | {
        readonly type: 'cards.moved';
        readonly data: { readonly from: Pile; readonly to: Target; readonly count: number };
      }
    | { readonly type: 'cards.collected'; readonly data: { readonly count: number } }
  );

export const RESULT_KEYS = { won: 'freecell.result.won', unfinished: 'freecell.result.unfinished' } as const;
export const ERROR_CODES = {
  finished: 'freecell.finished',
  notYourTurn: 'freecell.not-your-turn',
  empty: 'freecell.empty',
  badRun: 'freecell.bad-run',
  tooMany: 'freecell.too-many',
  badTarget: 'freecell.bad-target',
  cellsFull: 'freecell.cells-full',
  nothingToCollect: 'freecell.nothing-to-collect',
} as const;

const CASCADE_PILES: readonly Pile[] = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'];
const CASCADE_TARGETS: readonly Target[] = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'];
const CELL_PILES: readonly Pile[] = ['r0', 'r1', 'r2', 'r3'];
const indexOf = (pile: string): number => Number(pile.slice(1));

export const isWon = (state: Pick<FreecellState, 'foundations'>): boolean =>
  state.foundations.every((count) => count === 13);
export const isOver = (state: FreecellState): boolean => isWon(state) || state.log.length >= MAX_ACTIONS;
const stacksOn = (card: number, target: number) =>
  isRed(card) !== isRed(target) && cardRank(card) + 1 === cardRank(target);
const fitsFoundation = (state: Pick<FreecellState, 'foundations'>, card: number) =>
  state.foundations[cardSuit(card)] === cardRank(card);

export function initialState(setup: JsonValue = null, origin: RngState | null = null): FreecellState | null {
  if (
    origin === null ||
    typeof setup !== 'object' ||
    setup === null ||
    Array.isArray(setup) ||
    Object.keys(setup).length > 0
  )
    return null;
  const [deck] = shuffledDeck(origin);
  const cascades = Array.from({ length: CASCADES }, (_, column) =>
    deck.filter((_, index) => index % CASCADES === column),
  );
  return {
    cascades,
    cells: [null, null, null, null],
    foundations: [0, 0, 0, 0],
    moves: 0,
    log: [],
    setup: {},
    origin,
  };
}

/** Longest run that may move, given the destination is (or is not) an empty column. */
export function capacity(state: Pick<FreecellState, 'cascades' | 'cells'>, toEmptyColumn: boolean): number {
  const free = state.cells.filter((cell) => cell === null).length;
  const empty = state.cascades.filter((cascade) => cascade.length === 0).length - (toEmptyColumn ? 1 : 0);
  return (free + 1) * 2 ** Math.max(0, empty);
}

function lifted(state: FreecellState, from: Pile, count: number): readonly number[] | null {
  if (!Number.isInteger(count) || count < 1) return null;
  if (from.startsWith('r')) {
    const card = state.cells[indexOf(from)];
    return count === 1 && card !== null && card !== undefined ? [card] : null;
  }
  const cascade = state.cascades[indexOf(from)] ?? [];
  return count <= cascade.length ? cascade.slice(cascade.length - count) : null;
}

export function moveProblem(state: FreecellState, from: Pile, to: Target, count: number): string | null {
  const cards = lifted(state, from, count);
  if (!cards || cards.length === 0) return from.startsWith('r') ? ERROR_CODES.empty : ERROR_CODES.badRun;
  for (let i = 1; i < cards.length; i += 1)
    if (!stacksOn(cards[i] ?? 0, cards[i - 1] ?? 0)) return ERROR_CODES.badRun;
  const first = cards[0] ?? 0;
  if (to === 'f') return cards.length === 1 && fitsFoundation(state, first) ? null : ERROR_CODES.badTarget;
  if (to === 'r') {
    if (cards.length !== 1 || from.startsWith('r')) return ERROR_CODES.badTarget;
    return state.cells.includes(null) ? null : ERROR_CODES.cellsFull;
  }
  if (from === to) return ERROR_CODES.badTarget;
  const target = state.cascades[indexOf(to)] ?? [];
  const top = target.at(-1);
  if (top !== undefined && !stacksOn(first, top)) return ERROR_CODES.badTarget;
  if (cards.length > capacity(state, top === undefined)) return ERROR_CODES.tooMany;
  return null;
}

function collectable(state: FreecellState): Pile[] {
  const sources: Pile[] = [];
  state.cells.forEach((card, index) => {
    if (card !== null && fitsFoundation(state, card)) sources.push(CELL_PILES[index] ?? 'r0');
  });
  state.cascades.forEach((cascade, index) => {
    const top = cascade.at(-1);
    if (top !== undefined && fitsFoundation(state, top)) sources.push(CASCADE_PILES[index] ?? 'c0');
  });
  return sources;
}

export function validate(state: FreecellState, action: FreecellAction, actor: SeatIndex): Validation {
  if (isOver(state)) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== 0) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.type === 'auto')
    return collectable(state).length > 0 ? { ok: true } : { ok: false, code: ERROR_CODES.nothingToCollect };
  const problem = moveProblem(state, action.from, action.to, action.count);
  return problem === null ? { ok: true } : { ok: false, code: problem };
}

function applyMove(state: FreecellState, from: Pile, to: Target, count: number): FreecellState {
  const cards = lifted(state, from, count) ?? [];
  const cascades = state.cascades.map((cascade) => [...cascade]);
  const cells = [...state.cells];
  const foundations = [...state.foundations];
  if (from.startsWith('r')) cells[indexOf(from)] = null;
  else cascades[indexOf(from)]?.splice(-count, count);
  if (to === 'f') {
    const card = cards[0] ?? 0;
    foundations[cardSuit(card)] = (foundations[cardSuit(card)] ?? 0) + 1;
  } else if (to === 'r') {
    cells[cells.indexOf(null)] = cards[0] ?? null;
  } else cascades[indexOf(to)]?.push(...cards);
  return { ...state, cascades, cells, foundations };
}

export function play(
  state: FreecellState,
  action: FreecellAction,
  actor: SeatIndex,
): { state: FreecellState; events: FreecellEvent[] } {
  const log = [...state.log, { seat: actor, action }];
  const moves = state.moves + 1;
  if (action.type === 'auto') {
    let current = state;
    let count = 0;
    for (let sources = collectable(current); sources.length > 0; sources = collectable(current)) {
      current = applyMove(current, sources[0] ?? 'c0', 'f', 1);
      count += 1;
    }
    return { state: { ...current, moves, log }, events: [{ type: 'cards.collected', data: { count } }] };
  }
  return {
    state: { ...applyMove(state, action.from, action.to, action.count), moves, log },
    events: [{ type: 'cards.moved', data: { from: action.from, to: action.to, count: action.count } }],
  };
}

export const replayStep = (
  state: FreecellState,
  seat: number,
  action: FreecellAction,
): FreecellState | null => (validate(state, action, seat).ok ? play(state, action, seat).state : null);

const scoreOf = (state: FreecellState) => state.foundations.reduce((sum, count) => sum + count, 0) * 10;

export function viewOf(state: FreecellState, _viewer: Viewer): FreecellView {
  return {
    cascades: state.cascades,
    cells: state.cells,
    foundations: state.foundations,
    moves: state.moves,
    score: scoreOf(state),
    maxRun: capacity(state, false),
    canAuto: !isOver(state) && collectable(state).length > 0,
    won: isWon(state),
    over: isOver(state),
  };
}

function status(state: FreecellState): GameStatus {
  if (!isOver(state)) return { phase: 'ongoing' };
  const won = isWon(state);
  return {
    phase: 'finished',
    result: soloResult(won, won ? RESULT_KEYS.won : RESULT_KEYS.unfinished, {
      score: scoreOf(state),
      stats: { moves: state.moves },
    }),
  };
}

export function legalActions(state: FreecellState, actor: SeatIndex): FreecellAction[] {
  if (isOver(state) || actor !== 0) return [];
  const actions: FreecellAction[] = [];
  if (collectable(state).length > 0) actions.push({ type: 'auto' });
  const sources: { from: Pile; max: number }[] = [
    ...state.cascades.map((cascade, index) => ({ from: CASCADE_PILES[index] ?? 'c0', max: cascade.length })),
    ...CELL_PILES.map((from) => ({ from, max: 1 })),
  ];
  for (const { from, max } of sources) {
    for (let count = 1; count <= max; count += 1) {
      for (const to of [...CASCADE_TARGETS, 'r' as const, 'f' as const]) {
        if (moveProblem(state, from, to, count) === null) actions.push({ type: 'move', from, to, count });
      }
    }
  }
  return actions;
}

export const rules: GameRules<FreecellConfig, FreecellState, FreecellAction, FreecellView, FreecellEvent> = {
  setup: ({ seed }) => {
    const state = initialState({}, rngOrigin(seed));
    if (!state) throw new Error('freecell setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (isOver(state) ? [] : [0]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions,
};
