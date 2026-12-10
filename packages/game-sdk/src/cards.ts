import { nextInt, type RngState } from './rng.js';

/**
 * Shared helpers for games with a standard 52-card deck. A card is an integer 0–51:
 * suit = ⌊card / 13⌋ (0 clubs, 1 diamonds, 2 hearts, 3 spades) and rank = card mod 13
 * (0 ace, 1–9 the cards two to ten, 10 jack, 11 queen, 12 king).
 */
export const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
export type Suit = 0 | 1 | 2 | 3;
export const DECK_SIZE = 52;

const SUIT_INDEX: readonly Suit[] = [0, 1, 2, 3];
export const cardSuit = (card: number): Suit => SUIT_INDEX[Math.floor(card / 13) % 4] ?? 0;
export const cardRank = (card: number): number => card % 13;
export const isRed = (card: number): boolean => cardSuit(card) === 1 || cardSuit(card) === 2;
export const makeCard = (suit: number, rank: number): number => suit * 13 + rank;
export const isCard = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < DECK_SIZE;

/** Rank label printed on a card: A, 2–10, J, Q, K. */
export const rankLabel = (card: number): string =>
  ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][cardRank(card)] ?? '?';

/** Fisher–Yates shuffle driven by the game's seeded RNG; returns the shuffled copy and the advanced RNG. */
export function shuffle<T>(rng: RngState, items: readonly T[]): readonly [T[], RngState] {
  const result = [...items];
  let state = rng;
  for (let index = result.length - 1; index > 0; index -= 1) {
    const [pick, next] = nextInt(state, index + 1);
    state = next;
    const a = result[index];
    const b = result[pick];
    if (a === undefined || b === undefined) continue;
    result[index] = b;
    result[pick] = a;
  }
  return [result, state];
}

/** A freshly shuffled 52-card deck. */
export const shuffledDeck = (rng: RngState): readonly [number[], RngState] =>
  shuffle(
    rng,
    Array.from({ length: DECK_SIZE }, (_, card) => card),
  );
