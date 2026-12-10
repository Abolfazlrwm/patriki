/**
 * Crazy Eights AI (documented strategy). Levels:
 * - easy: plays a random playable card (an eight names a random suit);
 * - medium: keeps eights for last, plays the card whose suit it holds most of (dumping
 *   high-penalty cards on ties) and names the suit it holds most of;
 * - hard: medium plus opponent tracking. When the next player is close to going out it prefers a
 *   suit that player is known to lack, and it uses an eight to switch away from a suit it cannot
 *   follow later;
 * - expert: determinized Monte-Carlo. Unknown cards are dealt at random to the other hands and the
 *   stock (respecting known missing suits where possible), every candidate is played out with the
 *   medium policy for all seats, and the candidate with the best average finishing rank wins.
 */
import {
  aiRandom,
  cardRank,
  cardSuit,
  rngFromSeed,
  type Difficulty,
  type GameAI,
  type GameAIFactory,
  type Suit,
} from '@patriki/game-sdk';
import {
  EIGHT,
  fits,
  handPoints,
  isOver,
  legalActions,
  penalty,
  play,
  type CrazyEightsAction,
  type CrazyEightsState,
  type CrazyEightsView,
} from '../engine/rules.js';

const SUITS: readonly Suit[] = [0, 1, 2, 3];

function suitCounts(hand: readonly number[]): number[] {
  const counts = [0, 0, 0, 0];
  for (const card of hand)
    if (cardRank(card) !== EIGHT) counts[cardSuit(card)] = (counts[cardSuit(card)] ?? 0) + 1;
  return counts;
}

/** Suit to name with an eight: the most-held suit (excluding the eight itself), avoiding `avoid`. */
function bestSuit(hand: readonly number[], played: number, avoid: readonly Suit[] = []): Suit {
  const counts = suitCounts(hand.filter((card) => card !== played));
  let best: Suit = cardSuit(played);
  let bestValue = -Infinity;
  for (const suit of SUITS) {
    const value = (counts[suit] ?? 0) * 10 + (avoid.includes(suit) ? 5 : 0);
    if (value > bestValue) {
      bestValue = value;
      best = suit;
    }
  }
  return best;
}

interface Table {
  readonly hand: readonly number[];
  readonly playable: readonly number[];
  readonly nextLacks: readonly Suit[];
  readonly nextSize: number;
}

function heuristic(table: Table, level: 'medium' | 'hard'): CrazyEightsAction | null {
  const { hand, playable } = table;
  if (playable.length === 0) return null;
  const counts = suitCounts(hand);
  const threat = level === 'hard' && table.nextSize <= 2;
  const plain = playable.filter((card) => cardRank(card) !== EIGHT);
  const eights = playable.filter((card) => cardRank(card) === EIGHT);
  const score = (card: number) => {
    let value = (counts[cardSuit(card)] ?? 0) * 10 + penalty(card) / 10;
    if (threat && table.nextLacks.includes(cardSuit(card))) value += 40;
    return value;
  };
  if (plain.length > 0) {
    const ranked = [...plain].sort((a, b) => score(b) - score(a));
    const choice = ranked[0] ?? 0;
    // Hard: when the opponent is about to go out and we cannot force a missing suit, an eight can.
    if (
      threat &&
      eights.length > 0 &&
      table.nextLacks.length > 0 &&
      !table.nextLacks.includes(cardSuit(choice))
    ) {
      const eight = eights[0] ?? 0;
      return { type: 'play', card: eight, suit: bestSuit(hand, eight, table.nextLacks) };
    }
    return { type: 'play', card: choice };
  }
  const eight = eights[0] ?? 0;
  return { type: 'play', card: eight, suit: bestSuit(hand, eight, level === 'hard' ? table.nextLacks : []) };
}

function tableOf(view: CrazyEightsView, seat: number): Table {
  const next = (seat + 1) % view.players;
  return {
    hand: view.hand,
    playable: view.playable,
    nextLacks: view.lacks[next] ?? [],
    nextSize: view.handSizes[next] ?? 0,
  };
}

/** Medium policy on a full (simulated) state. */
function policy(state: CrazyEightsState): CrazyEightsAction {
  const seat = state.turn;
  const hand = state.hands[seat] ?? [];
  const playable = hand.filter((card) => fits(state, card));
  const action = heuristic({ hand, playable, nextLacks: [], nextSize: 99 }, 'medium');
  return action ?? legalActions(state, seat)[0] ?? { type: 'pass' };
}

/** Deals the unseen cards into a plausible full state. */
function determinize(
  view: CrazyEightsView,
  seat: number,
  random: () => number,
  seed: number,
): CrazyEightsState {
  const known = new Set([...view.hand, ...view.discard]);
  const unknown = Array.from({ length: 52 }, (_, card) => card).filter((card) => !known.has(card));
  for (let index = unknown.length - 1; index > 0; index -= 1) {
    const pick = Math.floor(random() * (index + 1));
    const a = unknown[index] ?? 0;
    unknown[index] = unknown[pick] ?? 0;
    unknown[pick] = a;
  }
  const hands: number[][] = view.handSizes.map(() => []);
  hands[seat] = [...view.hand];
  for (let other = 0; other < view.players; other += 1) {
    if (other === seat) continue;
    const lacks = view.lacks[other] ?? [];
    while ((hands[other]?.length ?? 0) < (view.handSizes[other] ?? 0) && unknown.length > 0) {
      const fit = unknown.findIndex((card) => cardRank(card) === EIGHT || !lacks.includes(cardSuit(card)));
      const [card] = unknown.splice(fit >= 0 ? fit : 0, 1);
      hands[other]?.push(card ?? 0);
    }
  }
  return {
    players: view.players,
    hands,
    stock: unknown,
    discard: view.discard,
    suit: view.suit,
    turn: view.turn,
    passes: 0,
    lacks: view.lacks,
    winner: null,
    blocked: false,
    rng: rngFromSeed((seed >>> 0).toString(16).padStart(64, '0')),
    log: [],
    setup: { players: view.players },
    origin: null,
  };
}

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

function rankAfter(state: CrazyEightsState, seat: number): number {
  let current = state;
  for (let steps = 0; steps < 400 && !isOver(current); steps += 1) {
    current = play(current, policy(current), current.turn).state;
  }
  const points = current.hands.map(handPoints);
  const mine = points[seat] ?? 0;
  return 1 + points.filter((value) => value < mine).length;
}

export function chooseAction(
  view: CrazyEightsView,
  seat: number,
  difficulty: Difficulty,
  seed: number,
  timeMs = 1000,
): CrazyEightsAction {
  const random = aiRandom(seed);
  if (view.playable.length === 0) return view.canDraw ? { type: 'draw' } : { type: 'pass' };
  if (difficulty === 'easy') {
    const card = view.playable[Math.floor(random() * view.playable.length)] ?? 0;
    return cardRank(card) === EIGHT
      ? { type: 'play', card, suit: SUITS[Math.floor(random() * 4)] ?? 0 }
      : { type: 'play', card };
  }
  const table = tableOf(view, seat);
  const fallback = heuristic(table, 'hard') ?? { type: 'pass' };
  if (difficulty === 'medium' || difficulty === 'hard') return heuristic(table, difficulty) ?? fallback;
  // Expert: candidates are every distinct play (eights with the two most useful suits).
  const candidates: CrazyEightsAction[] = [];
  for (const card of view.playable) {
    if (cardRank(card) !== EIGHT) candidates.push({ type: 'play', card });
    else {
      const first = bestSuit(view.hand, card, table.nextLacks);
      candidates.push({ type: 'play', card, suit: first });
    }
  }
  if (candidates.length === 1) return candidates[0] ?? fallback;
  const totals = candidates.map(() => 0);
  const counts = candidates.map(() => 0);
  const deadline = now() + timeMs * 0.8;
  for (let round = 0; round < 40; round += 1) {
    if (round >= 4 && now() > deadline) break;
    const world = determinize(view, seat, random, seed + round);
    candidates.forEach((action, index) => {
      const after = play(world, action, seat).state;
      totals[index] = (totals[index] ?? 0) + rankAfter(after, seat);
      counts[index] = (counts[index] ?? 0) + 1;
    });
  }
  let best = fallback;
  let bestValue = Infinity;
  candidates.forEach((action, index) => {
    const value = (totals[index] ?? 0) / Math.max(1, counts[index] ?? 0);
    // Ties keep the heuristic's preference.
    const bias =
      action.type === 'play' && fallback.type === 'play' && action.card === fallback.card ? -0.05 : 0;
    if (value + bias < bestValue) {
      bestValue = value + bias;
      best = action;
    }
  });
  return best;
}

export function createAI(difficulty: Difficulty): GameAI<CrazyEightsView, CrazyEightsAction> {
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

export const aiFactory: GameAIFactory<CrazyEightsView, CrazyEightsAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
