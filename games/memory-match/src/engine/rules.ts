import {
  nextInt,
  nextSeat,
  rngOrigin,
  scoreResult,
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
 * Memory Match (pairs) for 1–4 players. The cards are shuffled with the session RNG and laid face
 * down. On your turn, turn over two cards: a pair stays face up, scores a point and you go again; a
 * miss is shown until you continue, then the cards turn back and the next player goes. When every
 * pair is found, the most pairs wins (ties share the win). Alone, the goal is to clear the board
 * in as few turns as possible.
 */
export type MemoryMatchConfig = { readonly pairs: number };
export type MemoryMatchAction =
  { readonly type: 'flip'; readonly card: number } | { readonly type: 'continue' };

export const PAIR_COUNTS = [8, 12, 18] as const;

export interface MemoryMatchState {
  readonly players: number;
  /** Symbol of each card position. */
  readonly deck: readonly number[];
  /** Seat that found each card, or null while it is still in play. */
  readonly owner: readonly (number | null)[];
  readonly faceUp: readonly number[];
  readonly phase: 'pick' | 'review' | 'over';
  readonly turn: number;
  readonly scores: readonly number[];
  /** Positions that have ever been shown to everyone. */
  readonly seen: readonly boolean[];
  readonly turns: number;
  readonly log: readonly LoggedAction<MemoryMatchAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface CardView {
  readonly state: 'down' | 'up' | 'found';
  readonly symbol: number | null;
  readonly owner: number | null;
}

export interface MemoryMatchView {
  readonly players: number;
  readonly pairs: number;
  readonly cards: readonly CardView[];
  readonly phase: 'pick' | 'review' | 'over';
  readonly turn: number;
  readonly scores: readonly number[];
  readonly turns: number;
  /** Symbols of every card that has been shown face up so far (what an attentive player knows). */
  readonly seen: Readonly<Record<number, number>>;
}

export type MemoryMatchEvent = GameEvent &
  (
    | {
        readonly type: 'card.flipped';
        readonly data: { readonly seat: number; readonly card: number; readonly symbol: number };
      }
    | { readonly type: 'pair.found'; readonly data: { readonly seat: number; readonly symbol: number } }
    | { readonly type: 'pair.missed'; readonly data: { readonly seat: number } }
  );

export const RESULT_KEYS = {
  cleared: 'memory-match.result.cleared',
  most: 'memory-match.result.most',
  tie: 'memory-match.result.tie',
} as const;
export const ERROR_CODES = {
  finished: 'memory-match.finished',
  notYourTurn: 'memory-match.not-your-turn',
  phase: 'memory-match.wrong-phase',
  unavailable: 'memory-match.unavailable',
} as const;

export function initialState(
  setup: JsonValue = null,
  origin: RngState | null = null,
): MemoryMatchState | null {
  if (origin === null || typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const { players, pairs } = setup as Readonly<Record<string, JsonValue>>;
  if (typeof players !== 'number' || !Number.isInteger(players) || players < 1 || players > 4) return null;
  if (typeof pairs !== 'number' || !(PAIR_COUNTS as readonly number[]).includes(pairs)) return null;
  const deck = Array.from({ length: pairs * 2 }, (_, index) => Math.floor(index / 2));
  let rng = origin;
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const [pick, next] = nextInt(rng, index + 1);
    rng = next;
    const swap = deck[index] ?? 0;
    deck[index] = deck[pick] ?? 0;
    deck[pick] = swap;
  }
  return {
    players,
    deck,
    owner: deck.map(() => null),
    faceUp: [],
    phase: 'pick',
    turn: 0,
    scores: Array.from({ length: players }, () => 0),
    seen: deck.map(() => false),
    turns: 0,
    log: [],
    setup: { players, pairs },
    origin,
  };
}

export function validate(state: MemoryMatchState, action: MemoryMatchAction, actor: SeatIndex): Validation {
  if (state.phase === 'over') return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.type === 'continue')
    return state.phase === 'review' ? { ok: true } : { ok: false, code: ERROR_CODES.phase };
  if (state.phase !== 'pick') return { ok: false, code: ERROR_CODES.phase };
  const available =
    Number.isInteger(action.card) &&
    action.card >= 0 &&
    action.card < state.deck.length &&
    state.owner[action.card] === null &&
    !state.faceUp.includes(action.card);
  return available ? { ok: true } : { ok: false, code: ERROR_CODES.unavailable };
}

export function play(
  state: MemoryMatchState,
  action: MemoryMatchAction,
  actor: SeatIndex,
): { state: MemoryMatchState; events: MemoryMatchEvent[] } {
  const log = [...state.log, { seat: actor, action }];
  if (action.type === 'continue') {
    return {
      state: { ...state, faceUp: [], phase: 'pick', turn: nextSeat(state.turn, state.players), log },
      events: [],
    };
  }
  const symbol = state.deck[action.card] ?? 0;
  const seen = [...state.seen];
  seen[action.card] = true;
  const events: MemoryMatchEvent[] = [
    { type: 'card.flipped', data: { seat: actor, card: action.card, symbol } },
  ];
  const faceUp = [...state.faceUp, action.card];
  if (faceUp.length < 2) return { state: { ...state, faceUp, seen, log }, events };
  const [first = 0, second = 0] = faceUp;
  const turns = state.turns + 1;
  if (state.deck[first] === state.deck[second]) {
    const owner = [...state.owner];
    owner[first] = actor;
    owner[second] = actor;
    const scores = state.scores.map((value, seat) => (seat === actor ? value + 1 : value));
    const over = owner.every((value) => value !== null);
    events.push({ type: 'pair.found', data: { seat: actor, symbol } });
    return {
      state: { ...state, owner, scores, faceUp: [], seen, turns, phase: over ? 'over' : 'pick', log },
      events,
    };
  }
  events.push({ type: 'pair.missed', data: { seat: actor } });
  return { state: { ...state, faceUp, seen, turns, phase: 'review', log }, events };
}

export const replayStep = (
  state: MemoryMatchState,
  seat: number,
  action: MemoryMatchAction,
): MemoryMatchState | null => (validate(state, action, seat).ok ? play(state, action, seat).state : null);

export function viewOf(state: MemoryMatchState, _viewer: Viewer): MemoryMatchView {
  const seen: Record<number, number> = {};
  state.seen.forEach((shown, card) => {
    if (shown) seen[card] = state.deck[card] ?? 0;
  });
  return {
    players: state.players,
    pairs: state.deck.length / 2,
    cards: state.deck.map((symbol, card) => {
      const owner = state.owner[card] ?? null;
      if (owner !== null) return { state: 'found', symbol, owner };
      if (state.faceUp.includes(card)) return { state: 'up', symbol, owner: null };
      return { state: 'down', symbol: null, owner: null };
    }),
    phase: state.phase,
    turn: state.turn,
    scores: state.scores,
    turns: state.turns,
    seen,
  };
}

function status(state: MemoryMatchState): GameStatus {
  if (state.phase !== 'over') return { phase: 'ongoing' };
  const pairs = state.deck.length / 2;
  if (state.players === 1) {
    // Efficiency: 100 when every turn found a pair.
    return {
      phase: 'finished',
      result: soloResult(true, RESULT_KEYS.cleared, {
        score: Math.round((100 * pairs) / state.turns),
        stats: { turns: state.turns },
      }),
    };
  }
  const result = scoreResult(state.scores, RESULT_KEYS.most, { stats: { turns: state.turns } });
  return {
    phase: 'finished',
    result: result.outcome === 'draw' ? { ...result, reasonKey: RESULT_KEYS.tie } : result,
  };
}

export const rules: GameRules<
  MemoryMatchConfig,
  MemoryMatchState,
  MemoryMatchAction,
  MemoryMatchView,
  MemoryMatchEvent
> = {
  setup: ({ seed, config, players }) => {
    const state = initialState({ players: players.length, pairs: config.pairs }, rngOrigin(seed));
    if (!state) throw new Error('memory match setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (state.phase === 'over' ? [] : [state.turn]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions: (state, actor) => {
    if (state.phase === 'over' || actor !== state.turn) return [];
    if (state.phase === 'review') return [{ type: 'continue' as const }];
    return state.deck.flatMap((_, card) =>
      state.owner[card] === null && !state.faceUp.includes(card) ? [{ type: 'flip' as const, card }] : [],
    );
  },
};
