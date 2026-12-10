import {
  cardRank,
  cardSuit,
  makeCard,
  rngOrigin,
  scoreResult,
  shuffledDeck,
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
 * Hearts for four players. Each hand all 52 cards are dealt. Before play, each player passes three
 * cards: to the left in the first hand, to the right in the second, across in the third, and no
 * pass in the fourth (then the cycle repeats). The holder of the two of clubs leads it to the first
 * trick. Players must follow the led suit when they can; the highest card of the led suit (ace
 * high) wins the trick and leads the next. Hearts may not be led until a heart has been played
 * (unless the leader holds only hearts), and no heart or queen of spades may be played on the first
 * trick unless the player has nothing else. Each heart taken scores 1 point and the queen of spades
 * 13. A player who takes all 26 points "shoots the moon": they score 0 and everyone else 26. The
 * game ends when someone reaches the target score (50 or 100) at the end of a hand, or after 15
 * hands; the lowest total wins and equal totals share a place.
 */
export type HeartsConfig = { readonly target: number };
export type HeartsAction =
  | { readonly type: 'pass'; readonly cards: readonly number[] }
  | { readonly type: 'play'; readonly card: number };
export type Seat = 0 | 1 | 2 | 3;
export type Play = { readonly seat: number; readonly card: number };

export const TARGETS = [50, 100] as const;
export const MAX_HANDS = 15;
export const SEATS = 4;
export const TWO_OF_CLUBS = makeCard(0, 1);
export const QUEEN_OF_SPADES = makeCard(3, 11);
export const HEARTS = 2;
/** Pass offsets per hand: left, right, across, hold. */
export const PASS_OFFSETS = [1, 3, 2, 0] as const;

export interface HeartsState {
  readonly target: number;
  readonly hands: readonly (readonly number[])[];
  readonly phase: 'pass' | 'play' | 'over';
  readonly handNo: number;
  /** Cards each seat has chosen to pass (secret until everyone has chosen). */
  readonly passing: readonly (readonly number[] | null)[];
  /** Cards each seat received in this hand's pass. */
  readonly received: readonly (readonly number[])[];
  readonly trick: readonly Play[];
  readonly turn: number;
  /** Completed tricks of the current hand (public). */
  readonly tricks: readonly { readonly winner: number; readonly plays: readonly Play[] }[];
  readonly taken: readonly number[];
  readonly scores: readonly number[];
  readonly heartsBroken: boolean;
  /** Totals added at the end of each finished hand. */
  readonly history: readonly (readonly number[])[];
  readonly rng: RngState;
  readonly log: readonly LoggedAction<HeartsAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface HeartsView {
  readonly seat: number | null;
  readonly hand: readonly number[];
  readonly handSizes: readonly number[];
  readonly phase: 'pass' | 'play' | 'over';
  readonly handNo: number;
  readonly passOffset: number;
  /** Whether each seat has chosen its cards to pass (not which cards). */
  readonly passed: readonly boolean[];
  /** The viewer's own pass choice, once made. */
  readonly myPass: readonly number[] | null;
  readonly received: readonly number[];
  readonly trick: readonly Play[];
  readonly lastTrick: { readonly winner: number; readonly plays: readonly Play[] } | null;
  readonly tricks: readonly { readonly winner: number; readonly plays: readonly Play[] }[];
  readonly turn: number;
  readonly taken: readonly number[];
  readonly scores: readonly number[];
  readonly history: readonly (readonly number[])[];
  readonly heartsBroken: boolean;
  readonly target: number;
  /** Cards the viewer may play now. */
  readonly legal: readonly number[];
  readonly over: boolean;
}

export type HeartsEvent = GameEvent &
  (
    | { readonly type: 'cards.passed'; readonly data: { readonly seat: number } }
    | { readonly type: 'cards.exchanged'; readonly data: { readonly offset: number } }
    | { readonly type: 'card.played'; readonly data: { readonly seat: number; readonly card: number } }
    | { readonly type: 'trick.won'; readonly data: { readonly seat: number; readonly points: number } }
    | {
        readonly type: 'hand.scored';
        readonly data: { readonly points: readonly number[]; readonly moon: number | null };
      }
  );

export const RESULT_KEYS = { score: 'hearts.result.score' } as const;
export const ERROR_CODES = {
  finished: 'hearts.finished',
  notYourTurn: 'hearts.not-your-turn',
  wrongPhase: 'hearts.wrong-phase',
  passThree: 'hearts.pass-three',
  notInHand: 'hearts.not-in-hand',
  leadTwo: 'hearts.lead-two-of-clubs',
  followSuit: 'hearts.follow-suit',
  heartsNotBroken: 'hearts.hearts-not-broken',
  noPointsFirst: 'hearts.no-points-first-trick',
  alreadyPassed: 'hearts.already-passed',
} as const;

export const points = (card: number): number =>
  card === QUEEN_OF_SPADES ? 13 : cardSuit(card) === HEARTS ? 1 : 0;
/** Ace high: 2 → 0 … ace → 12. */
export const strength = (card: number): number => (cardRank(card) + 12) % 13;
const sortHand = (hand: readonly number[]) => [...hand].sort((a, b) => a - b);

function deal(rng: RngState): { hands: number[][]; rng: RngState } {
  const [deck, next] = shuffledDeck(rng);
  return {
    hands: Array.from({ length: SEATS }, (_, seat) => sortHand(deck.slice(seat * 13, seat * 13 + 13))),
    rng: next,
  };
}

const holderOfTwo = (hands: readonly (readonly number[])[]) =>
  Math.max(
    0,
    hands.findIndex((hand) => hand.includes(TWO_OF_CLUBS)),
  );

type HandFields =
  'hands' | 'phase' | 'passing' | 'received' | 'trick' | 'turn' | 'tricks' | 'taken' | 'heartsBroken' | 'rng';

/** Deals a new hand (the pass phase is skipped on "hold" hands). */
function startHand(base: Pick<HeartsState, 'handNo'>, rng: RngState): Pick<HeartsState, HandFields> {
  const dealt = deal(rng);
  const hold = PASS_OFFSETS[base.handNo % 4] === 0;
  return {
    hands: dealt.hands,
    phase: hold ? 'play' : 'pass',
    passing: [null, null, null, null],
    received: [[], [], [], []],
    trick: [],
    turn: holderOfTwo(dealt.hands),
    tricks: [],
    taken: [0, 0, 0, 0],
    heartsBroken: false,
    rng: dealt.rng,
  };
}

export function initialState(setup: JsonValue = null, origin: RngState | null = null): HeartsState | null {
  if (origin === null || typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const target = (setup as Readonly<Record<string, JsonValue>>)['target'];
  if (typeof target !== 'number' || !(TARGETS as readonly number[]).includes(target)) return null;
  const base = { target, handNo: 0, scores: [0, 0, 0, 0], history: [], log: [], setup: { target }, origin };
  return { ...base, ...startHand(base, origin) };
}

export const passOffset = (state: Pick<HeartsState, 'handNo'>): number => PASS_OFFSETS[state.handNo % 4] ?? 0;

/** Cards `seat` may play now (empty when it is not their turn). */
export function legalCards(state: HeartsState, seat: number): number[] {
  if (state.phase !== 'play' || seat !== state.turn) return [];
  const hand = state.hands[seat] ?? [];
  const firstTrick = state.tricks.length === 0;
  if (state.trick.length === 0) {
    if (firstTrick) return hand.includes(TWO_OF_CLUBS) ? [TWO_OF_CLUBS] : [];
    const nonHearts = hand.filter((card) => cardSuit(card) !== HEARTS);
    return state.heartsBroken || nonHearts.length === 0 ? [...hand] : nonHearts;
  }
  const led = cardSuit(state.trick[0]?.card ?? 0);
  const follow = hand.filter((card) => cardSuit(card) === led);
  if (follow.length > 0) return follow;
  if (firstTrick) {
    const safe = hand.filter((card) => points(card) === 0);
    if (safe.length > 0) return safe;
  }
  return [...hand];
}

export function validate(state: HeartsState, action: HeartsAction, actor: SeatIndex): Validation {
  if (state.phase === 'over') return { ok: false, code: ERROR_CODES.finished };
  const hand = state.hands[actor] ?? [];
  if (action.type === 'pass') {
    if (state.phase !== 'pass') return { ok: false, code: ERROR_CODES.wrongPhase };
    if (state.passing[actor] !== null) return { ok: false, code: ERROR_CODES.alreadyPassed };
    if (action.cards.length !== 3 || new Set(action.cards).size !== 3)
      return { ok: false, code: ERROR_CODES.passThree };
    if (!action.cards.every((card) => hand.includes(card))) return { ok: false, code: ERROR_CODES.notInHand };
    return { ok: true };
  }
  if (state.phase !== 'play') return { ok: false, code: ERROR_CODES.wrongPhase };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (!hand.includes(action.card)) return { ok: false, code: ERROR_CODES.notInHand };
  if (legalCards(state, actor).includes(action.card)) return { ok: true };
  if (state.trick.length === 0 && state.tricks.length === 0) return { ok: false, code: ERROR_CODES.leadTwo };
  if (state.trick.length === 0) return { ok: false, code: ERROR_CODES.heartsNotBroken };
  const led = cardSuit(state.trick[0]?.card ?? 0);
  if (hand.some((card) => cardSuit(card) === led)) return { ok: false, code: ERROR_CODES.followSuit };
  return { ok: false, code: ERROR_CODES.noPointsFirst };
}

export function play(
  state: HeartsState,
  action: HeartsAction,
  actor: SeatIndex,
): { state: HeartsState; events: HeartsEvent[] } {
  const log = [...state.log, { seat: actor, action }];
  if (action.type === 'pass') {
    const passing = state.passing.map((cards, seat) => (seat === actor ? sortHand(action.cards) : cards));
    const events: HeartsEvent[] = [{ type: 'cards.passed', data: { seat: actor } }];
    if (passing.some((cards) => cards === null)) return { state: { ...state, passing, log }, events };
    const offset = passOffset(state);
    const received = Array.from(
      { length: SEATS },
      (_, seat) => passing[(seat - offset + SEATS) % SEATS] ?? [],
    );
    const hands = state.hands.map((hand, seat) =>
      sortHand([...hand.filter((card) => !(passing[seat] ?? []).includes(card)), ...(received[seat] ?? [])]),
    );
    events.push({ type: 'cards.exchanged', data: { offset } });
    return {
      state: { ...state, hands, passing, received, phase: 'play', turn: holderOfTwo(hands), log },
      events,
    };
  }
  const hands = state.hands.map((hand, seat) =>
    seat === actor ? hand.filter((card) => card !== action.card) : hand,
  );
  const trick = [...state.trick, { seat: actor, card: action.card }];
  const heartsBroken = state.heartsBroken || cardSuit(action.card) === HEARTS;
  const events: HeartsEvent[] = [{ type: 'card.played', data: { seat: actor, card: action.card } }];
  if (trick.length < SEATS) {
    return { state: { ...state, hands, trick, heartsBroken, turn: (actor + 1) % SEATS, log }, events };
  }
  const led = cardSuit(trick[0]?.card ?? 0);
  const winner = trick
    .filter((p) => cardSuit(p.card) === led)
    .reduce((best, p) => (strength(p.card) > strength(best.card) ? p : best)).seat;
  const won = trick.reduce((sum, p) => sum + points(p.card), 0);
  const taken = state.taken.map((value, seat) => (seat === winner ? value + won : value));
  const tricks = [...state.tricks, { winner, plays: trick }];
  events.push({ type: 'trick.won', data: { seat: winner, points: won } });
  if (tricks.length < 13) {
    return { state: { ...state, hands, trick: [], tricks, taken, heartsBroken, turn: winner, log }, events };
  }
  const moon = taken.findIndex((value) => value === 26);
  const added = moon >= 0 ? taken.map((_, seat) => (seat === moon ? 0 : 26)) : taken;
  const scores = state.scores.map((value, seat) => value + (added[seat] ?? 0));
  events.push({ type: 'hand.scored', data: { points: added, moon: moon >= 0 ? moon : null } });
  const handNo = state.handNo + 1;
  const base = { ...state, scores, history: [...state.history, added], handNo, log };
  if (scores.some((value) => value >= state.target) || handNo >= MAX_HANDS) {
    return {
      state: { ...base, hands, trick: [], tricks, taken, heartsBroken, phase: 'over' },
      events,
    };
  }
  return { state: { ...base, ...startHand(base, state.rng) }, events };
}

export const replayStep = (state: HeartsState, seat: number, action: HeartsAction): HeartsState | null =>
  validate(state, action, seat).ok ? play(state, action, seat).state : null;

export function viewOf(state: HeartsState, viewer: Viewer): HeartsView {
  const own = viewer.kind === 'seat' && viewer.seat >= 0 && viewer.seat < SEATS ? viewer.seat : null;
  return {
    seat: own,
    hand: own === null ? [] : (state.hands[own] ?? []),
    handSizes: state.hands.map((hand) => hand.length),
    phase: state.phase,
    handNo: state.handNo,
    passOffset: passOffset(state),
    passed: state.passing.map((cards) => cards !== null),
    myPass: own === null ? null : (state.passing[own] ?? null),
    received: own === null || state.phase === 'pass' ? [] : (state.received[own] ?? []),
    trick: state.trick,
    lastTrick: state.tricks.at(-1) ?? null,
    tricks: state.tricks,
    turn: state.turn,
    taken: state.taken,
    scores: state.scores,
    history: state.history,
    heartsBroken: state.heartsBroken,
    target: state.target,
    legal: own === null ? [] : legalCards(state, own),
    over: state.phase === 'over',
  };
}

function status(state: HeartsState): GameStatus {
  if (state.phase !== 'over') return { phase: 'ongoing' };
  return {
    phase: 'finished',
    result: scoreResult(state.scores, RESULT_KEYS.score, {
      lowerIsBetter: true,
      stats: { hands: state.handNo },
    }),
  };
}

/** Three-card combinations are too many to list; the pass lists the three highest cards. */
export function legalActions(state: HeartsState, actor: SeatIndex): HeartsAction[] {
  if (state.phase === 'pass') {
    if (state.passing[actor] !== null) return [];
    const hand = [...(state.hands[actor] ?? [])].sort((a, b) => strength(b) - strength(a));
    return [{ type: 'pass', cards: hand.slice(0, 3) }];
  }
  return legalCards(state, actor).map((card) => ({ type: 'play', card }));
}

export const rules: GameRules<HeartsConfig, HeartsState, HeartsAction, HeartsView, HeartsEvent> = {
  setup: ({ seed, config }) => {
    const state = initialState({ target: config.target }, rngOrigin(seed));
    if (!state) throw new Error('hearts setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => {
    if (state.phase === 'over') return [];
    if (state.phase === 'pass') return state.passing.flatMap((cards, seat) => (cards === null ? [seat] : []));
    return [state.turn];
  },
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions,
};
