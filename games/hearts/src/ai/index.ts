/**
 * Hearts AI (documented strategy). Levels:
 * - easy: a beginner. Passes its three highest cards and always plays its lowest legal card;
 * - medium: passes the most dangerous cards (queen, king and ace of spades, high hearts), ducks
 *   under the current winner with its highest safe card, takes point-free last-seat tricks with a
 *   high card, and discards the queen of spades and high hearts when void;
 * - hard: medium plus card counting (played cards and known void suits). It leads low spades to
 *   flush out the queen when it does not hold it, avoids leading suits an opponent is void in, and
 *   passes to create a void;
 * - expert: determinized Monte-Carlo. Unseen cards are dealt to the other players consistently with
 *   known voids and passed cards, each legal card is played out to the end of the hand with the hard
 *   policy for every seat, and the card with the fewest expected points is chosen.
 */
import {
  aiRandom,
  cardSuit,
  rngFromSeed,
  type Difficulty,
  type GameAI,
  type GameAIFactory,
} from '@patriki/game-sdk';
import {
  HEARTS,
  legalCards,
  play,
  points,
  QUEEN_OF_SPADES,
  SEATS,
  strength,
  type HeartsAction,
  type HeartsState,
  type HeartsView,
  type Play,
} from '../engine/rules.js';

const SPADES = 3;
const KING_OF_SPADES = QUEEN_OF_SPADES + 1;
const ACE_OF_SPADES = 39;

interface Table {
  readonly seat: number;
  readonly hand: readonly number[];
  readonly legal: readonly number[];
  readonly trick: readonly Play[];
  readonly tricks: readonly { readonly winner: number; readonly plays: readonly Play[] }[];
}

const lowest = (cards: readonly number[]) => [...cards].sort((a, b) => strength(a) - strength(b))[0] ?? 0;
const highest = (cards: readonly number[]) => [...cards].sort((a, b) => strength(b) - strength(a))[0] ?? 0;

function playedCards(table: Table): Set<number> {
  return new Set([
    ...table.tricks.flatMap((trick) => trick.plays.map((p) => p.card)),
    ...table.trick.map((p) => p.card),
  ]);
}

/** voids[seat] = suits that seat has shown it does not hold. */
function voids(table: Table): Set<number>[] {
  const result = Array.from({ length: SEATS }, () => new Set<number>());
  for (const trick of [...table.tricks.map((t) => t.plays), table.trick]) {
    const led = cardSuit(trick[0]?.card ?? 0);
    for (const p of trick.slice(1)) if (cardSuit(p.card) !== led) result[p.seat]?.add(led);
  }
  return result;
}

function danger(card: number, hand: readonly number[], hard: boolean): number {
  if (card === QUEEN_OF_SPADES) return 100;
  const spades = hand.filter((c) => cardSuit(c) === SPADES).length;
  if ((card === ACE_OF_SPADES || card === KING_OF_SPADES) && !(hard && spades >= 5)) return 80;
  let value = strength(card) + (cardSuit(card) === HEARTS ? 20 : 0);
  if (hard) {
    const suit = cardSuit(card);
    const count = hand.filter((c) => cardSuit(c) === suit).length;
    if (suit !== SPADES && suit !== HEARTS && count <= 2) value += 15;
  }
  return value;
}

export function choosePass(hand: readonly number[], difficulty: Difficulty): number[] {
  if (difficulty === 'easy') return [...hand].sort((a, b) => strength(b) - strength(a)).slice(0, 3);
  const hard = difficulty !== 'medium';
  return [...hand].sort((a, b) => danger(b, hand, hard) - danger(a, hand, hard) || b - a).slice(0, 3);
}

export function heuristicCard(table: Table, level: 'medium' | 'hard'): number {
  const { legal, trick } = table;
  if (legal.length === 1) return legal[0] ?? 0;
  const played = playedCards(table);
  const queenOut = !played.has(QUEEN_OF_SPADES) && !table.hand.includes(QUEEN_OF_SPADES);
  if (trick.length === 0) {
    if (level === 'hard') {
      const known = voids(table);
      const lowSpades = legal.filter(
        (c) => cardSuit(c) === SPADES && strength(c) < strength(QUEEN_OF_SPADES),
      );
      if (queenOut && lowSpades.length > 0) return highest(lowSpades);
      const safeSuits = legal.filter(
        (c) => !known.some((suits, seat) => seat !== table.seat && suits.has(cardSuit(c))) && points(c) === 0,
      );
      if (safeSuits.length > 0) return lowest(safeSuits);
    }
    const noPoints = legal.filter(
      (c) =>
        points(c) === 0 && !(queenOut && strength(c) > strength(QUEEN_OF_SPADES) && cardSuit(c) === SPADES),
    );
    return lowest(noPoints.length > 0 ? noPoints : legal);
  }
  const led = cardSuit(trick[0]?.card ?? 0);
  const following = legal.every((c) => cardSuit(c) === led);
  if (!following) {
    if (legal.includes(QUEEN_OF_SPADES)) return QUEEN_OF_SPADES;
    if (queenOut) {
      const bigSpades = legal.filter((c) => c === ACE_OF_SPADES || c === KING_OF_SPADES);
      if (bigSpades.length > 0) return bigSpades[0] ?? 0;
    }
    const hearts = legal.filter((c) => cardSuit(c) === HEARTS);
    return highest(hearts.length > 0 ? hearts : legal);
  }
  const winning = trick
    .filter((p) => cardSuit(p.card) === led)
    .reduce((best, p) => Math.max(best, strength(p.card)), -1);
  const safe = legal.filter((c) => strength(c) < winning);
  if (safe.length > 0) return highest(safe);
  const trickPoints = trick.reduce((sum, p) => sum + points(p.card), 0);
  if (trick.length === SEATS - 1 && trickPoints === 0) {
    const notQueen = legal.filter((c) => c !== QUEEN_OF_SPADES);
    return highest(notQueen.length > 0 ? notQueen : legal);
  }
  // Must win anyway or may be overtaken: spend the lowest card, never the queen if avoidable.
  const notQueen = legal.filter((c) => c !== QUEEN_OF_SPADES);
  return lowest(notQueen.length > 0 ? notQueen : legal);
}

const tableOf = (view: HeartsView, seat: number): Table => ({
  seat,
  hand: view.hand,
  legal: view.legal,
  trick: view.trick,
  tricks: view.tricks,
});

/** Builds a full state consistent with what `seat` knows. */
function determinize(view: HeartsView, seat: number, random: () => number, seed: number): HeartsState {
  const table = tableOf(view, seat);
  const played = playedCards(table);
  const hands: number[][] = Array.from({ length: SEATS }, () => []);
  hands[seat] = [...view.hand];
  // Cards we passed are with the receiver unless already played.
  if (view.myPass && view.passOffset !== 0 && view.phase === 'play') {
    const receiver = (seat + view.passOffset) % SEATS;
    for (const card of view.myPass) if (!played.has(card)) hands[receiver]?.push(card);
  }
  const assigned = new Set(hands.flat());
  const unknown = Array.from({ length: 52 }, (_, card) => card).filter(
    (card) => !played.has(card) && !assigned.has(card),
  );
  for (let index = unknown.length - 1; index > 0; index -= 1) {
    const pick = Math.floor(random() * (index + 1));
    const a = unknown[index] ?? 0;
    unknown[index] = unknown[pick] ?? 0;
    unknown[pick] = a;
  }
  const known = voids(table);
  for (const card of unknown) {
    const open = [0, 1, 2, 3].filter((s) => s !== seat && (hands[s]?.length ?? 0) < (view.handSizes[s] ?? 0));
    const fitting = open.filter((s) => !known[s]?.has(cardSuit(card)));
    const choice = (fitting.length > 0 ? fitting : open)[
      Math.floor(random() * Math.max(1, (fitting.length > 0 ? fitting : open).length))
    ];
    if (choice !== undefined) hands[choice]?.push(card);
  }
  return {
    target: 1000,
    hands,
    phase: 'play',
    handNo: view.handNo,
    passing: [null, null, null, null],
    received: [[], [], [], []],
    trick: view.trick,
    turn: view.turn,
    tricks: view.tricks,
    taken: view.taken,
    scores: [0, 0, 0, 0],
    heartsBroken: view.heartsBroken,
    history: [],
    rng: rngFromSeed((seed >>> 0).toString(16).padStart(64, '0')),
    log: [],
    setup: { target: 1000 },
    origin: null,
  };
}

/** Points `seat` ends this hand with (shooting the moon counts as −26). */
function playOutHand(state: HeartsState, seat: number): number {
  let current = state;
  const handNo = state.handNo;
  while (current.handNo === handNo && current.phase === 'play') {
    const turn = current.turn;
    const card = heuristicCard(
      {
        seat: turn,
        hand: current.hands[turn] ?? [],
        legal: legalCards(current, turn),
        trick: current.trick,
        tricks: current.tricks,
      },
      'hard',
    );
    const next = play(current, { type: 'play', card }, turn).state;
    if (next.handNo !== handNo || next.phase !== 'play') {
      const added = next.history.at(-1) ?? [];
      const mine = added[seat] ?? 0;
      return mine === 0 && added.some((value) => value === 26) ? -26 : mine;
    }
    current = next;
  }
  return current.taken[seat] ?? 0;
}

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

export function chooseAction(
  view: HeartsView,
  seat: number,
  difficulty: Difficulty,
  seed: number,
  timeMs = 1000,
): HeartsAction {
  if (view.phase === 'pass') return { type: 'pass', cards: choosePass(view.hand, difficulty) };
  const table = tableOf(view, seat);
  if (difficulty === 'easy') return { type: 'play', card: lowest(view.legal) };
  if (difficulty === 'medium' || difficulty === 'hard')
    return { type: 'play', card: heuristicCard(table, difficulty) };
  const fallback = heuristicCard(table, 'hard');
  if (view.legal.length <= 1) return { type: 'play', card: fallback };
  const random = aiRandom(seed);
  const totals = view.legal.map(() => 0);
  let rounds = 0;
  const deadline = now() + timeMs * 0.8;
  for (; rounds < 60; rounds += 1) {
    if (rounds >= 6 && now() > deadline) break;
    const world = determinize(view, seat, random, seed + rounds);
    view.legal.forEach((card, index) => {
      totals[index] =
        (totals[index] ?? 0) + playOutHand(play(world, { type: 'play', card }, seat).state, seat);
    });
  }
  let best = fallback;
  let bestValue = Infinity;
  view.legal.forEach((card, index) => {
    const value = (totals[index] ?? 0) / Math.max(1, rounds) - (card === fallback ? 0.05 : 0);
    if (value < bestValue) {
      bestValue = value;
      best = card;
    }
  });
  return { type: 'play', card: best };
}

export function createAI(difficulty: Difficulty): GameAI<HeartsView, HeartsAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve(
            chooseAction(
              request.observation,
              request.seat,
              difficulty,
              request.seed,
              Math.min(request.budget.timeMs, 1500),
            ),
          ),
  };
}

export const aiFactory: GameAIFactory<HeartsView, HeartsAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
