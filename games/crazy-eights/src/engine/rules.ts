import {
  cardRank,
  cardSuit,
  rngOrigin,
  scoreResult,
  shuffle,
  shuffledDeck,
  type GameEvent,
  type GameRules,
  type GameStatus,
  type JsonValue,
  type LoggedAction,
  type RngState,
  type SeatIndex,
  type Suit,
  type Validation,
  type Viewer,
} from '@patriki/game-sdk';

/**
 * Crazy Eights for 2–4 players with one 52-card deck. Two players get seven cards each, three or
 * four players five each; the next stock card starts the discard pile (its suit is the active
 * suit, even when it is an eight). On your turn play a card of the active suit or of the same rank
 * as the top card, or any eight, which lets you name the next suit. If you cannot play you must
 * draw one card at a time until you can; when the stock runs out the discard pile (except its top
 * card) is shuffled into a new stock. With nothing to draw and nothing to play you pass. The first
 * player to empty their hand wins. If every player passes in a row the game is blocked. Other
 * players are ranked by the points left in their hands (eight 50, picture cards 10, ace 1, other
 * cards their number), fewest first. House rule: after 1,200 actions the game ends as blocked.
 */
export type CrazyEightsConfig = Readonly<Record<string, never>>;
export type CrazyEightsAction =
  | { readonly type: 'play'; readonly card: number; readonly suit?: Suit | undefined }
  | { readonly type: 'draw' }
  | { readonly type: 'pass' };

export const EIGHT = 7;
export const MAX_ACTIONS = 1200;

export interface CrazyEightsState {
  readonly players: number;
  readonly hands: readonly (readonly number[])[];
  readonly stock: readonly number[];
  /** Face-up pile; the last card is on top. */
  readonly discard: readonly number[];
  readonly suit: Suit;
  readonly turn: number;
  readonly passes: number;
  /** Suits each seat was seen not to hold (it had to draw while that suit was active). */
  readonly lacks: readonly (readonly Suit[])[];
  readonly winner: number | null;
  readonly blocked: boolean;
  readonly rng: RngState;
  readonly log: readonly LoggedAction<CrazyEightsAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface CrazyEightsView {
  readonly players: number;
  /** The viewer's own cards (empty for spectators). */
  readonly hand: readonly number[];
  readonly seat: number | null;
  readonly handSizes: readonly number[];
  readonly discard: readonly number[];
  readonly top: number;
  readonly suit: Suit;
  readonly stock: number;
  readonly turn: number;
  readonly lacks: readonly (readonly Suit[])[];
  /** Cards the viewer may play now. */
  readonly playable: readonly number[];
  readonly canDraw: boolean;
  readonly canPass: boolean;
  readonly over: boolean;
  readonly winner: number | null;
  /** Every hand, revealed only when the game is over. */
  readonly revealed: readonly (readonly number[])[] | null;
}

export type CrazyEightsEvent = GameEvent &
  (
    | {
        readonly type: 'card.played';
        readonly data: { readonly seat: number; readonly card: number; readonly suit: Suit };
      }
    | { readonly type: 'card.drawn'; readonly data: { readonly seat: number; readonly reshuffled: boolean } }
    | { readonly type: 'turn.passed'; readonly data: { readonly seat: number } }
  );

export const RESULT_KEYS = {
  out: 'crazy-eights.result.out',
  blocked: 'crazy-eights.result.blocked',
} as const;
export const ERROR_CODES = {
  finished: 'crazy-eights.finished',
  notYourTurn: 'crazy-eights.not-your-turn',
  notInHand: 'crazy-eights.not-in-hand',
  noMatch: 'crazy-eights.no-match',
  nameSuit: 'crazy-eights.name-suit',
  noSuit: 'crazy-eights.no-suit',
  canPlay: 'crazy-eights.can-play',
  mustDraw: 'crazy-eights.must-draw',
  nothingToDraw: 'crazy-eights.nothing-to-draw',
} as const;

/** Penalty points for a card left in hand. */
export function penalty(card: number): number {
  const rank = cardRank(card);
  if (rank === EIGHT) return 50;
  if (rank >= 10) return 10;
  return rank + 1;
}

export const handPoints = (hand: readonly number[]): number =>
  hand.reduce((sum, card) => sum + penalty(card), 0);

const top = (state: Pick<CrazyEightsState, 'discard'>): number => state.discard.at(-1) ?? 0;

/** Whether `card` may be played on the current pile. */
export const fits = (state: Pick<CrazyEightsState, 'discard' | 'suit'>, card: number): boolean =>
  cardRank(card) === EIGHT || cardSuit(card) === state.suit || cardRank(card) === cardRank(top(state));

export const playableCards = (state: CrazyEightsState, seat: number): number[] =>
  (state.hands[seat] ?? []).filter((card) => fits(state, card));

const canRefill = (state: CrazyEightsState) => state.stock.length > 0 || state.discard.length > 1;

export const isOver = (state: CrazyEightsState): boolean => state.winner !== null || state.blocked;

export function initialState(
  setup: JsonValue = null,
  origin: RngState | null = null,
): CrazyEightsState | null {
  if (origin === null || typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const players = (setup as Readonly<Record<string, JsonValue>>)['players'];
  if (typeof players !== 'number' || !Number.isInteger(players) || players < 2 || players > 4) return null;
  const [deck, rng] = shuffledDeck(origin);
  const size = players === 2 ? 7 : 5;
  const hands = Array.from({ length: players }, (_, seat) => deck.slice(seat * size, seat * size + size));
  const starter = deck[players * size] ?? 0;
  return {
    players,
    hands,
    stock: deck.slice(players * size + 1),
    discard: [starter],
    suit: cardSuit(starter),
    turn: 0,
    passes: 0,
    lacks: hands.map(() => []),
    winner: null,
    blocked: false,
    rng,
    log: [],
    setup: { players },
    origin,
  };
}

export function validate(state: CrazyEightsState, action: CrazyEightsAction, actor: SeatIndex): Validation {
  if (isOver(state)) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.type === 'play') {
    if (!(state.hands[actor] ?? []).includes(action.card)) return { ok: false, code: ERROR_CODES.notInHand };
    if (!fits(state, action.card)) return { ok: false, code: ERROR_CODES.noMatch };
    if (cardRank(action.card) === EIGHT && action.suit === undefined)
      return { ok: false, code: ERROR_CODES.nameSuit };
    if (cardRank(action.card) !== EIGHT && action.suit !== undefined)
      return { ok: false, code: ERROR_CODES.noSuit };
    return { ok: true };
  }
  if (playableCards(state, actor).length > 0) return { ok: false, code: ERROR_CODES.canPlay };
  if (action.type === 'draw')
    return canRefill(state) ? { ok: true } : { ok: false, code: ERROR_CODES.nothingToDraw };
  return canRefill(state) ? { ok: false, code: ERROR_CODES.mustDraw } : { ok: true };
}

const nextTurn = (state: CrazyEightsState) => (state.turn + 1) % state.players;

export function play(
  state: CrazyEightsState,
  action: CrazyEightsAction,
  actor: SeatIndex,
): { state: CrazyEightsState; events: CrazyEightsEvent[] } {
  const seat = actor;
  const log = [...state.log, { seat, action }];
  const limit = log.length >= MAX_ACTIONS;
  if (action.type === 'draw') {
    let stock = state.stock;
    let discard = state.discard;
    let rng = state.rng;
    const reshuffled = stock.length === 0;
    if (reshuffled) {
      const [fresh, next] = shuffle(rng, discard.slice(0, -1));
      stock = fresh;
      rng = next;
      discard = [top(state)];
    }
    const [card, ...rest] = stock;
    const hands = state.hands.map((hand, index) => (index === seat ? [...hand, card ?? 0] : hand));
    const lacks = state.lacks.map((suits, index) =>
      index === seat && !suits.includes(state.suit) ? [...suits, state.suit].sort() : suits,
    );
    return {
      state: { ...state, hands, stock: rest, discard, rng, lacks, blocked: limit, log },
      events: [{ type: 'card.drawn', data: { seat, reshuffled } }],
    };
  }
  if (action.type === 'pass') {
    const passes = state.passes + 1;
    return {
      state: { ...state, passes, blocked: passes >= state.players || limit, turn: nextTurn(state), log },
      events: [{ type: 'turn.passed', data: { seat } }],
    };
  }
  const hands = state.hands.map((hand, index) =>
    index === seat ? hand.filter((card) => card !== action.card) : hand,
  );
  const suit = action.suit ?? cardSuit(action.card);
  const won = (hands[seat] ?? []).length === 0;
  // A seat that plays a suit evidently holds it again.
  const lacks = state.lacks.map((suits, index) =>
    index === seat ? suits.filter((s) => s !== cardSuit(action.card)) : suits,
  );
  return {
    state: {
      ...state,
      hands,
      discard: [...state.discard, action.card],
      suit,
      passes: 0,
      lacks,
      winner: won ? seat : null,
      blocked: !won && limit,
      turn: won ? seat : nextTurn(state),
      log,
    },
    events: [{ type: 'card.played', data: { seat, card: action.card, suit } }],
  };
}

export const replayStep = (
  state: CrazyEightsState,
  seat: number,
  action: CrazyEightsAction,
): CrazyEightsState | null => (validate(state, action, seat).ok ? play(state, action, seat).state : null);

export function viewOf(state: CrazyEightsState, viewer: Viewer): CrazyEightsView {
  const own = viewer.kind === 'seat' && viewer.seat >= 0 && viewer.seat < state.players ? viewer.seat : null;
  const over = isOver(state);
  const mine = own !== null && !over && own === state.turn;
  const playable = mine ? playableCards(state, own) : [];
  return {
    players: state.players,
    hand: own === null ? [] : (state.hands[own] ?? []),
    seat: own,
    handSizes: state.hands.map((hand) => hand.length),
    discard: state.discard,
    top: top(state),
    suit: state.suit,
    stock: state.stock.length,
    turn: state.turn,
    lacks: state.lacks,
    playable,
    canDraw: mine && playable.length === 0 && canRefill(state),
    canPass: mine && playable.length === 0 && !canRefill(state),
    over,
    winner: state.winner,
    revealed: over ? state.hands : null,
  };
}

function status(state: CrazyEightsState): GameStatus {
  if (!isOver(state)) return { phase: 'ongoing' };
  const points = state.hands.map(handPoints);
  const total = points.reduce((sum, value) => sum + value, 0);
  return {
    phase: 'finished',
    result: scoreResult(points, state.winner === null ? RESULT_KEYS.blocked : RESULT_KEYS.out, {
      lowerIsBetter: true,
      stats: { points: total },
    }),
  };
}

export function legalActions(state: CrazyEightsState, actor: SeatIndex): CrazyEightsAction[] {
  if (isOver(state) || actor !== state.turn) return [];
  const plays = playableCards(state, actor).flatMap((card): CrazyEightsAction[] =>
    cardRank(card) === EIGHT
      ? ([0, 1, 2, 3] as const).map((suit) => ({ type: 'play', card, suit }))
      : [{ type: 'play', card }],
  );
  if (plays.length > 0) return plays;
  return canRefill(state) ? [{ type: 'draw' }] : [{ type: 'pass' }];
}

export const rules: GameRules<
  CrazyEightsConfig,
  CrazyEightsState,
  CrazyEightsAction,
  CrazyEightsView,
  CrazyEightsEvent
> = {
  setup: ({ seed, players }) => {
    const state = initialState({ players: players.length }, rngOrigin(seed));
    if (!state) throw new Error('crazy eights setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (isOver(state) ? [] : [state.turn]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions,
};
