import { rngOrigin, SerializationError, type GamePlayer } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  play,
  rules,
  serializer,
  viewOf,
  type MemoryMatchState,
} from '../src/index.js';

const ctx = { now: 0 };
const start = (players = 2, pairs = 8, seed = '7a'.repeat(32)): MemoryMatchState => {
  const state = initialState({ players, pairs }, rngOrigin(seed));
  if (!state) throw new Error('setup');
  return state;
};
const partnerOf = (state: MemoryMatchState, card: number) =>
  state.deck.findIndex((symbol, index) => index !== card && symbol === state.deck[card]);
const mismatchOf = (state: MemoryMatchState, card: number) =>
  state.deck.findIndex(
    (symbol, index) => index !== card && symbol !== state.deck[card] && state.owner[index] === null,
  );
const seats = (count: number): GamePlayer[] =>
  Array.from({ length: count }, (_, seat) => ({
    seat,
    ref: `p${seat}`,
    kind: 'human',
    displayName: `P${seat}`,
  }));

describe('memory match rules', () => {
  it('deals each symbol exactly twice, deterministically, and hides face-down cards', () => {
    const state = start();
    expect(state.deck).toHaveLength(16);
    for (let symbol = 0; symbol < 8; symbol += 1)
      expect(state.deck.filter((s) => s === symbol)).toHaveLength(2);
    expect(start()).toEqual(state);
    const view = viewOf(state, { kind: 'seat', seat: 0 });
    expect(view.cards.every((card) => card.symbol === null)).toBe(true);
    expect(view.seen).toEqual({});
    expect(initialState({ players: 5, pairs: 8 }, rngOrigin('7a'.repeat(32)))).toBeNull();
  });

  it('a pair scores and keeps the turn; a miss is reviewed, then the turn passes', () => {
    const state = start();
    const found = play(
      play(state, { type: 'flip', card: 0 }, 0).state,
      { type: 'flip', card: partnerOf(state, 0) },
      0,
    );
    expect(found.events.some((event) => event.type === 'pair.found')).toBe(true);
    expect(found.state.scores).toEqual([1, 0]);
    expect(found.state.turn).toBe(0);
    const first = play(
      found.state,
      { type: 'flip', card: mismatchOf(found.state, 0) === -1 ? 1 : mismatchOf(found.state, 0) },
      0,
    ).state;
    const up = first.faceUp[0] ?? 0;
    expect(rules.validate(first, { type: 'flip', card: up }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.unavailable,
    });
    const miss = play(first, { type: 'flip', card: mismatchOf(first, up) }, 0).state;
    expect(miss.phase).toBe('review');
    expect(viewOf(miss, { kind: 'seat', seat: 1 }).cards.filter((card) => card.state === 'up')).toHaveLength(
      2,
    );
    expect(rules.validate(miss, { type: 'flip', card: 5 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.phase,
    });
    expect(rules.validate(miss, { type: 'continue' }, 1, ctx)).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
    const next = play(miss, { type: 'continue' }, 0).state;
    expect(next.turn).toBe(1);
    expect(Object.keys(viewOf(next, { kind: 'seat', seat: 1 }).seen)).toHaveLength(4);
  });

  it('ends when all pairs are found: most pairs wins, ties share, solo scores efficiency', () => {
    const clear = (state: MemoryMatchState) => {
      let current = state;
      while (current.phase !== 'over') {
        const card = current.owner.findIndex((owner) => owner === null);
        current = play(
          play(current, { type: 'flip', card }, current.turn).state,
          { type: 'flip', card: partnerOf(current, card) },
          current.turn,
        ).state;
      }
      return current;
    };
    const solo = clear(start(1));
    expect(rules.status(solo)).toMatchObject({
      result: { reasonKey: 'memory-match.result.cleared', stats: { won: true, score: 100 } },
    });
    const duo = clear(start(2));
    expect(rules.status(duo)).toMatchObject({
      result: {
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
    expect(rules.activeSeats(duo)).toEqual([]);
  });

  it('round-trips through the serializer and passes conformance for 1, 2 and 4 players', () => {
    const state = play(start(), { type: 'flip', card: 3 }, 0).state;
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).faceUp).toEqual([3]);
    expect(() => serializer.deserialize({ ...(json as object), setup: { players: 2, pairs: 7 } }, 1)).toThrow(
      SerializationError,
    );
    expect(
      runConformance(definition, { playouts: 2, invalidActions: [{ type: 'flip', card: 99 }] }).failures,
    ).toEqual([]);
    expect(runConformance(definition, { playouts: 2, players: seats(2) }).failures).toEqual([]);
    expect(runConformance(definition, { playouts: 1, players: seats(4) }).failures).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
