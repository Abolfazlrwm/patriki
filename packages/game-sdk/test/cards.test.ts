import { describe, expect, it } from 'vitest';
import {
  cardRank,
  cardSuit,
  isCard,
  isRed,
  makeCard,
  rankLabel,
  rngFromSeed,
  shuffle,
  shuffledDeck,
} from '../src/index.js';

const seed = 'ab'.repeat(32);

describe('card helpers', () => {
  it('encodes suit and rank', () => {
    expect(cardSuit(0)).toBe(0);
    expect(cardSuit(51)).toBe(3);
    expect(cardRank(13)).toBe(0);
    expect(rankLabel(makeCard(2, 0))).toBe('A');
    expect(rankLabel(makeCard(3, 9))).toBe('10');
    expect(rankLabel(makeCard(1, 12))).toBe('K');
    expect(isRed(makeCard(1, 5))).toBe(true);
    expect(isRed(makeCard(3, 5))).toBe(false);
    expect(isCard(52)).toBe(false);
    expect(isCard(0)).toBe(true);
  });

  it('shuffles deterministically and keeps every card exactly once', () => {
    const [a, rngA] = shuffledDeck(rngFromSeed(seed));
    const [b] = shuffledDeck(rngFromSeed(seed));
    expect(a).toEqual(b);
    expect([...a].sort((x, y) => x - y)).toEqual(Array.from({ length: 52 }, (_, i) => i));
    expect(a).not.toEqual(Array.from({ length: 52 }, (_, i) => i));
    expect(rngA.counter).toBeGreaterThan(0);
    const [c] = shuffledDeck(rngA);
    expect(c).not.toEqual(a);
    expect(shuffle(rngFromSeed(seed), [])[0]).toEqual([]);
  });
});
