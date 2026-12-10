import { cardSuit, makeCard, rngOrigin, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  handPoints,
  initialState,
  legalActions,
  play,
  rules,
  serializer,
  viewOf,
  type CrazyEightsState,
} from '../src/index.js';

const ctx = { now: 0 };
const seats = (count: number) =>
  Array.from({ length: count }, (_, seat) => ({
    seat,
    ref: `test:${seat}`,
    kind: 'human' as const,
    displayName: `P${seat + 1}`,
  }));
const seed = (n: number) => n.toString(16).padStart(64, '0');
const start = (players = 2, n = 1): CrazyEightsState => {
  const state = initialState({ players }, rngOrigin(seed(n)));
  if (!state) throw new Error('setup');
  return state;
};
/** A hand-built position: seat 0 holds `hand0`, seat 1 holds `hand1`, top card `topCard`. */
const position = (
  hand0: number[],
  hand1: number[],
  topCard: number,
  stock: number[] = [],
): CrazyEightsState => ({
  ...start(),
  hands: [hand0, hand1],
  discard: [topCard],
  suit: cardSuit(topCard),
  stock,
  lacks: [[], []],
});

describe('crazy eights rules', () => {
  it('deals 7 cards for two players and 5 for three or four, with every card exactly once', () => {
    for (const players of [2, 3, 4]) {
      const state = start(players);
      const size = players === 2 ? 7 : 5;
      expect(state.hands.every((hand) => hand.length === size)).toBe(true);
      const all = [...state.hands.flat(), ...state.stock, ...state.discard].sort((a, b) => a - b);
      expect(all).toEqual(Array.from({ length: 52 }, (_, i) => i));
    }
    expect(initialState({ players: 5 }, rngOrigin(seed(1)))).toBeNull();
  });

  it('accepts suit and rank matches and eights, and rejects the rest', () => {
    const fiveOfHearts = makeCard(2, 4);
    const state = position(
      [makeCard(2, 9), makeCard(0, 4), makeCard(3, 7), makeCard(0, 1)],
      [1, 2],
      fiveOfHearts,
    );
    expect(rules.validate(state, { type: 'play', card: makeCard(2, 9) }, 0, ctx)).toEqual({ ok: true });
    expect(rules.validate(state, { type: 'play', card: makeCard(0, 4) }, 0, ctx)).toEqual({ ok: true });
    expect(rules.validate(state, { type: 'play', card: makeCard(0, 1) }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.noMatch,
    });
    expect(rules.validate(state, { type: 'play', card: makeCard(3, 7) }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.nameSuit,
    });
    expect(rules.validate(state, { type: 'play', card: makeCard(2, 9), suit: 1 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.noSuit,
    });
    expect(rules.validate(state, { type: 'play', card: 51 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.notInHand,
    });
    expect(rules.validate(state, { type: 'play', card: 1 }, 1, ctx)).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
    expect(rules.validate(state, { type: 'draw' }, 0, ctx)).toMatchObject({ code: ERROR_CODES.canPlay });
    const eight = play(state, { type: 'play', card: makeCard(3, 7), suit: 1 }, 0).state;
    expect(eight.suit).toBe(1);
    expect(eight.turn).toBe(1);
  });

  it('draws until playable, reshuffles the discard pile, and passes only when nothing is left', () => {
    let state = position([makeCard(0, 1)], [makeCard(0, 2), makeCard(0, 3)], makeCard(2, 4), [
      makeCard(2, 6),
    ]);
    expect(rules.validate(state, { type: 'pass' }, 0, ctx)).toMatchObject({ code: ERROR_CODES.mustDraw });
    state = play(state, { type: 'draw' }, 0).state;
    expect(state.hands[0]).toContain(makeCard(2, 6));
    expect(state.turn).toBe(0);
    expect(state.lacks[0]).toEqual([2]);
    state = play(state, { type: 'play', card: makeCard(2, 6) }, 0).state;
    // Seat 1 cannot play hearts or a seven; the stock is empty, so the pile under the top is reshuffled.
    const reshuffle = { ...state, discard: [makeCard(1, 9), makeCard(2, 6)] };
    const drawn = play(reshuffle, { type: 'draw' }, 1);
    expect(drawn.events[0]).toMatchObject({ data: { reshuffled: true } });
    expect(drawn.state.discard).toEqual([makeCard(2, 6)]);
    expect(drawn.state.hands[1]).toContain(makeCard(1, 9));
    // Nothing to draw and nothing to play: pass; everyone passing blocks the game.
    let stuck = position([makeCard(0, 1)], [makeCard(0, 2)], makeCard(2, 4));
    expect(rules.validate(stuck, { type: 'draw' }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.nothingToDraw,
    });
    stuck = play(stuck, { type: 'pass' }, 0).state;
    stuck = play(stuck, { type: 'pass' }, 1).state;
    expect(stuck.blocked).toBe(true);
    expect(rules.status(stuck)).toMatchObject({
      phase: 'finished',
      result: {
        reasonKey: 'crazy-eights.result.blocked',
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
  });

  it('emptying the hand wins and ranks the others by points', () => {
    const state = position([makeCard(2, 9)], [makeCard(0, 7), makeCard(1, 12)], makeCard(2, 4));
    const done = play(state, { type: 'play', card: makeCard(2, 9) }, 0).state;
    expect(done.winner).toBe(0);
    expect(handPoints(done.hands[1] ?? [])).toBe(60);
    expect(rules.status(done)).toMatchObject({
      result: { reasonKey: 'crazy-eights.result.out', stats: { points: 60 } },
    });
    expect(rules.validate(done, { type: 'draw' }, 1, ctx)).toMatchObject({ code: ERROR_CODES.finished });
  });

  it('never shows another seat its opponents’ cards or the stock order', () => {
    const state = start(3, 7);
    for (const seat of [0, 1, 2]) {
      const view = viewOf(state, { kind: 'seat', seat });
      const json = JSON.stringify(view);
      expect(view.hand).toEqual(state.hands[seat]);
      for (const other of [0, 1, 2].filter((s) => s !== seat)) {
        for (const card of state.hands[other] ?? []) expect(view.hand).not.toContain(card);
      }
      expect(json).not.toContain('"stock":[');
      expect(json).not.toContain('rng');
      expect(view.revealed).toBeNull();
    }
    const spectator = viewOf(state, { kind: 'spectator' });
    expect(spectator.hand).toEqual([]);
  });

  it('round-trips through the serializer and passes conformance', () => {
    let state = start(3, 3);
    for (let i = 0; i < 12; i += 1) {
      const action = legalActions(state, state.turn)[0];
      if (!action) break;
      state = play(state, action, state.turn).state;
    }
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).hands).toEqual(state.hands);
    expect(() => serializer.deserialize({ ...(json as object), setup: { players: 9 } }, 1)).toThrow(
      SerializationError,
    );
    expect(
      runConformance(definition, { playouts: 3, invalidActions: [{ type: 'play', card: 99 }] }).failures,
    ).toEqual([]);
    expect(runConformance(definition, { playouts: 2, players: seats(4) }).failures).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  }, 60_000);
});
