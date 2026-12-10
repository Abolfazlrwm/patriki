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
 * Klondike solitaire. 28 cards are dealt to seven tableau columns (1–7 cards, only the top card
 * face up); the other 24 form the stock. Drawing turns one or three cards (by configuration) from
 * the stock onto the waste; an empty stock can be refilled from the waste at any time. Build the
 * four foundations up by suit from ace to king. On the tableau, build down in alternating colours;
 * a face-up run can be moved as a unit, and only a king (or a run starting with one) may fill an
 * empty column. A face-down card is turned over when it becomes the top card. Scoring: +10 per card
 * to a foundation, +5 waste to tableau, +5 per turned card, −15 foundation back to tableau (never
 * below zero). The game is won when all 52 cards are on the foundations; after 1,000 actions it
 * ends unfinished.
 */
export type KlondikeConfig = { readonly draw: number };
export type From = 'w' | 't0' | 't1' | 't2' | 't3' | 't4' | 't5' | 't6' | 'f0' | 'f1' | 'f2' | 'f3';
export type To = 't0' | 't1' | 't2' | 't3' | 't4' | 't5' | 't6' | 'f';
export type KlondikeAction =
  | { readonly type: 'draw' }
  | { readonly type: 'move'; readonly from: From; readonly to: To; readonly count: number }
  | { readonly type: 'auto' };

export const DRAWS = [1, 3] as const;
export const MAX_ACTIONS = 1000;
export const COLUMNS = 7;

export interface Column {
  readonly down: readonly number[];
  readonly up: readonly number[];
}

export interface KlondikeState {
  readonly draw: number;
  readonly tableau: readonly Column[];
  /** Face-down stock; the last card is drawn first. */
  readonly stock: readonly number[];
  /** Face-up waste; the last card is on top. */
  readonly waste: readonly number[];
  /** Cards on each suit's foundation (the top card's rank is count − 1). */
  readonly foundations: readonly number[];
  readonly score: number;
  readonly moves: number;
  readonly recycles: number;
  readonly log: readonly LoggedAction<KlondikeAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface KlondikeView {
  readonly draw: number;
  readonly tableau: readonly { readonly down: number; readonly up: readonly number[] }[];
  readonly stock: number;
  /** Up to three waste cards, the last one on top (playable). */
  readonly waste: readonly number[];
  readonly wasteCount: number;
  readonly foundations: readonly number[];
  readonly score: number;
  readonly moves: number;
  readonly canAuto: boolean;
  readonly won: boolean;
  readonly over: boolean;
}

export type KlondikeEvent = GameEvent &
  (
    | { readonly type: 'stock.drawn'; readonly data: { readonly count: number; readonly recycled: boolean } }
    | {
        readonly type: 'cards.moved';
        readonly data: { readonly from: From; readonly to: To; readonly count: number };
      }
    | { readonly type: 'cards.collected'; readonly data: { readonly count: number } }
  );

export const RESULT_KEYS = { won: 'klondike.result.won', unfinished: 'klondike.result.unfinished' } as const;
export const ERROR_CODES = {
  finished: 'klondike.finished',
  notYourTurn: 'klondike.not-your-turn',
  empty: 'klondike.empty',
  badRun: 'klondike.bad-run',
  badTarget: 'klondike.bad-target',
  nothingToCollect: 'klondike.nothing-to-collect',
} as const;

const TABLEAU: readonly To[] = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const TABLEAU_FROM: readonly From[] = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const FOUNDATION_FROM: readonly From[] = ['f0', 'f1', 'f2', 'f3'];
const columnIndex = (pile: string): number => Number(pile.slice(1));

export const isWon = (state: Pick<KlondikeState, 'foundations'>): boolean =>
  state.foundations.every((count) => count === 13);
export const isOver = (state: KlondikeState): boolean => isWon(state) || state.log.length >= MAX_ACTIONS;

export function initialState(setup: JsonValue = null, origin: RngState | null = null): KlondikeState | null {
  if (origin === null || typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const draw = (setup as Readonly<Record<string, JsonValue>>)['draw'];
  if (typeof draw !== 'number' || !(DRAWS as readonly number[]).includes(draw)) return null;
  const [deck] = shuffledDeck(origin);
  let next = 0;
  const tableau = Array.from({ length: COLUMNS }, (_, column) => {
    const cards = deck.slice(next, next + column + 1);
    next += column + 1;
    return { down: cards.slice(0, -1), up: cards.slice(-1) };
  });
  return {
    draw,
    tableau,
    stock: deck.slice(next),
    waste: [],
    foundations: [0, 0, 0, 0],
    score: 0,
    moves: 0,
    recycles: 0,
    log: [],
    setup: { draw },
    origin,
  };
}

/** Whether `card` may go on top of `target` in the tableau (`null` = empty column). */
export const stacksOn = (card: number, target: number | null): boolean =>
  target === null
    ? cardRank(card) === 12
    : isRed(card) !== isRed(target) && cardRank(card) + 1 === cardRank(target);

const fitsFoundation = (state: Pick<KlondikeState, 'foundations'>, card: number) =>
  state.foundations[cardSuit(card)] === cardRank(card);

/** The cards a move would lift, or null when the source cannot supply them. */
function lifted(state: KlondikeState, from: From, count: number): readonly number[] | null {
  if (!Number.isInteger(count) || count < 1) return null;
  if (from === 'w') return count === 1 && state.waste.length > 0 ? state.waste.slice(-1) : null;
  if (from.startsWith('f')) {
    const suit = columnIndex(from);
    const size = state.foundations[suit] ?? 0;
    return count === 1 && size > 0 ? [suit * 13 + size - 1] : null;
  }
  const column = state.tableau[columnIndex(from)];
  if (!column || count > column.up.length) return null;
  return column.up.slice(column.up.length - count);
}

export function moveProblem(state: KlondikeState, from: From, to: To, count: number): string | null {
  const cards = lifted(state, from, count);
  if (!cards || cards.length === 0)
    return from === 'w' || from.startsWith('f') ? ERROR_CODES.empty : ERROR_CODES.badRun;
  for (let i = 1; i < cards.length; i += 1) {
    if (!stacksOn(cards[i] ?? 0, cards[i - 1] ?? 0)) return ERROR_CODES.badRun;
  }
  const first = cards[0] ?? 0;
  if (to === 'f') {
    if (cards.length !== 1 || from.startsWith('f') || !fitsFoundation(state, first))
      return ERROR_CODES.badTarget;
    return null;
  }
  if (from === to) return ERROR_CODES.badTarget;
  const target = state.tableau[columnIndex(to)];
  if (!target) return ERROR_CODES.badTarget;
  const top = target.up.at(-1) ?? (target.down.length > 0 ? -1 : null);
  if (top === -1 || !stacksOn(first, top)) return ERROR_CODES.badTarget;
  return null;
}

/** Cards that can go to the foundations right now (from the waste and column tops). */
function collectable(state: KlondikeState): From[] {
  const sources: From[] = [];
  const wasteTop = state.waste.at(-1);
  if (wasteTop !== undefined && fitsFoundation(state, wasteTop)) sources.push('w');
  state.tableau.forEach((column, index) => {
    const top = column.up.at(-1);
    if (top !== undefined && fitsFoundation(state, top)) sources.push(TABLEAU_FROM[index] ?? 't0');
  });
  return sources;
}

export function validate(state: KlondikeState, action: KlondikeAction, actor: SeatIndex): Validation {
  if (isOver(state)) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== 0) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.type === 'draw')
    return state.stock.length + state.waste.length > 0
      ? { ok: true }
      : { ok: false, code: ERROR_CODES.empty };
  if (action.type === 'auto')
    return collectable(state).length > 0 ? { ok: true } : { ok: false, code: ERROR_CODES.nothingToCollect };
  const problem = moveProblem(state, action.from, action.to, action.count);
  return problem === null ? { ok: true } : { ok: false, code: problem };
}

/** Applies a validated move (no validation). */
function applyMove(state: KlondikeState, from: From, to: To, count: number): KlondikeState {
  const cards = lifted(state, from, count) ?? [];
  let { score } = state;
  let waste = state.waste;
  const foundations = [...state.foundations];
  const tableau = state.tableau.map((column) => ({ down: column.down, up: column.up }));
  if (from === 'w') waste = waste.slice(0, -1);
  else if (from.startsWith('f')) {
    const suit = columnIndex(from);
    foundations[suit] = (foundations[suit] ?? 1) - 1;
    score -= 15;
  } else {
    const index = columnIndex(from);
    const column = tableau[index] ?? { down: [], up: [] };
    let up = column.up.slice(0, column.up.length - count);
    let down = column.down;
    if (up.length === 0 && down.length > 0) {
      up = down.slice(-1);
      down = down.slice(0, -1);
      score += 5;
    }
    tableau[index] = { down, up };
  }
  if (to === 'f') {
    const card = cards[0] ?? 0;
    foundations[cardSuit(card)] = (foundations[cardSuit(card)] ?? 0) + 1;
    score += 10;
  } else {
    const index = columnIndex(to);
    const column = tableau[index] ?? { down: [], up: [] };
    tableau[index] = { down: column.down, up: [...column.up, ...cards] };
    if (from === 'w') score += 5;
  }
  return { ...state, tableau, waste, foundations, score: Math.max(0, score) };
}

export function play(
  state: KlondikeState,
  action: KlondikeAction,
  actor: SeatIndex,
): { state: KlondikeState; events: KlondikeEvent[] } {
  const log = [...state.log, { seat: actor, action }];
  const moves = state.moves + 1;
  if (action.type === 'draw') {
    if (state.stock.length === 0) {
      return {
        state: {
          ...state,
          stock: [...state.waste].reverse(),
          waste: [],
          recycles: state.recycles + 1,
          moves,
          log,
        },
        events: [{ type: 'stock.drawn', data: { count: 0, recycled: true } }],
      };
    }
    const count = Math.min(state.draw, state.stock.length);
    const drawn = state.stock.slice(state.stock.length - count).reverse();
    return {
      state: {
        ...state,
        stock: state.stock.slice(0, state.stock.length - count),
        waste: [...state.waste, ...drawn],
        moves,
        log,
      },
      events: [{ type: 'stock.drawn', data: { count, recycled: false } }],
    };
  }
  if (action.type === 'auto') {
    let current = state;
    let count = 0;
    for (let sources = collectable(current); sources.length > 0; sources = collectable(current)) {
      current = applyMove(current, sources[0] ?? 'w', 'f', 1);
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
  state: KlondikeState,
  seat: number,
  action: KlondikeAction,
): KlondikeState | null => (validate(state, action, seat).ok ? play(state, action, seat).state : null);

export function viewOf(state: KlondikeState, _viewer: Viewer): KlondikeView {
  return {
    draw: state.draw,
    tableau: state.tableau.map((column) => ({ down: column.down.length, up: column.up })),
    stock: state.stock.length,
    waste: state.waste.slice(-3),
    wasteCount: state.waste.length,
    foundations: state.foundations,
    score: state.score,
    moves: state.moves,
    canAuto: !isOver(state) && collectable(state).length > 0,
    won: isWon(state),
    over: isOver(state),
  };
}

function status(state: KlondikeState): GameStatus {
  if (!isOver(state)) return { phase: 'ongoing' };
  const won = isWon(state);
  return {
    phase: 'finished',
    result: soloResult(won, won ? RESULT_KEYS.won : RESULT_KEYS.unfinished, {
      score: state.score,
      stats: { moves: state.moves },
    }),
  };
}

/** Every legal move (the draw first, then moves to foundations and tableau columns). */
export function legalActions(state: KlondikeState, actor: SeatIndex): KlondikeAction[] {
  if (isOver(state) || actor !== 0) return [];
  const actions: KlondikeAction[] = [];
  if (state.stock.length + state.waste.length > 0) actions.push({ type: 'draw' });
  if (collectable(state).length > 0) actions.push({ type: 'auto' });
  const sources: { from: From; max: number }[] = [
    { from: 'w', max: 1 },
    ...state.tableau.map((column, index) => ({ from: TABLEAU_FROM[index] ?? 't0', max: column.up.length })),
    ...FOUNDATION_FROM.map((from) => ({ from, max: 1 })),
  ];
  for (const { from, max } of sources) {
    for (let count = 1; count <= max; count += 1) {
      for (const to of [...TABLEAU, 'f' as const]) {
        if (moveProblem(state, from, to, count) === null) actions.push({ type: 'move', from, to, count });
      }
    }
  }
  return actions;
}

export const rules: GameRules<KlondikeConfig, KlondikeState, KlondikeAction, KlondikeView, KlondikeEvent> = {
  setup: ({ seed, config }) => {
    const state = initialState({ draw: config.draw }, rngOrigin(seed));
    if (!state) throw new Error('klondike setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (isOver(state) ? [] : [0]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions,
};
