import { makeCard, rngOrigin, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  legalActions,
  play,
  rules,
  serializer,
  viewOf,
  type KlondikeState,
} from '../src/index.js';

const ctx = { now: 0 };
const seed = (n: number) => n.toString(16).padStart(64, '0');
const start = (draw = 1, n = 1): KlondikeState => {
  const state = initialState({ draw }, rngOrigin(seed(n)));
  if (!state) throw new Error('setup');
  return state;
};
const empty = { down: [], up: [] };
const columns = (...cols: { down: number[]; up: number[] }[]) => [
  ...cols,
  ...Array.from({ length: 7 - cols.length }, () => empty),
];
const C = (suit: number, rank: number) => makeCard(suit, rank); // suit 0 clubs, 1 diamonds, 2 hearts, 3 spades; rank 0 = ace

describe('klondike rules', () => {
  it('deals 1–7 cards per column with one face-up card and 24 in the stock', () => {
    const state = start();
    expect(state.tableau.map((c) => c.down.length + c.up.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(state.tableau.every((c) => c.up.length === 1)).toBe(true);
    expect(state.stock).toHaveLength(24);
    const all = [...state.stock, ...state.tableau.flatMap((c) => [...c.down, ...c.up])];
    expect(new Set(all).size).toBe(52);
    // The view never contains face-down cards, only their number.
    const view = viewOf(state, { kind: 'seat', seat: 0 });
    expect(view.tableau.map((c) => c.down)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(JSON.stringify(view)).not.toContain('"stock":[');
  });

  it('draws one or three cards and recycles the waste', () => {
    let state = start(3);
    state = play(state, { type: 'draw' }, 0).state;
    expect(state.waste).toHaveLength(3);
    expect(state.stock).toHaveLength(21);
    let one: KlondikeState = { ...start(1), stock: [C(0, 4), C(1, 4)], waste: [] };
    one = play(one, { type: 'draw' }, 0).state;
    expect(one.waste).toEqual([C(1, 4)]);
    one = play(one, { type: 'draw' }, 0).state;
    one = play(one, { type: 'draw' }, 0).state;
    expect(one.stock).toEqual([C(0, 4), C(1, 4)]);
    expect(one.waste).toEqual([]);
    expect(one.recycles).toBe(1);
    const none: KlondikeState = { ...one, stock: [], waste: [] };
    expect(rules.validate(none, { type: 'draw' }, 0, ctx)).toMatchObject({ code: ERROR_CODES.empty });
  });

  it('builds down in alternating colours, moves runs, fills empty columns with kings and flips cards', () => {
    const state: KlondikeState = {
      ...start(),
      tableau: columns(
        { down: [C(0, 0)], up: [C(3, 9), C(2, 8), C(0, 7)] }, // 10♠ 9♥ 8♣ over a hidden ace
        { down: [], up: [C(1, 10)] }, // J♦
        { down: [], up: [C(2, 12)] }, // K♥
      ),
      stock: [],
      waste: [C(3, 6)], // 7♠
    };
    expect(rules.validate(state, { type: 'move', from: 'w', to: 't0', count: 1 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.badTarget,
    });
    expect(rules.validate(state, { type: 'move', from: 't0', to: 't1', count: 2 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.badTarget,
    });
    expect(rules.validate(state, { type: 'move', from: 't0', to: 't1', count: 4 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.badRun,
    });
    const moved = play(state, { type: 'move', from: 't0', to: 't1', count: 3 }, 0).state;
    expect(moved.tableau[1]?.up).toEqual([C(1, 10), C(3, 9), C(2, 8), C(0, 7)]);
    // The hidden ace was turned over (+5).
    expect(moved.tableau[0]?.up).toEqual([C(0, 0)]);
    expect(moved.score).toBe(5);
    expect(rules.validate(moved, { type: 'move', from: 't2', to: 't3', count: 1 }, 0, ctx)).toEqual({
      ok: true,
    });
    expect(rules.validate(moved, { type: 'move', from: 't1', to: 't3', count: 1 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.badTarget,
    });
  });

  it('builds foundations by suit, allows moving back for −15 and collects automatically', () => {
    let state: KlondikeState = {
      ...start(),
      tableau: columns({ down: [], up: [C(2, 1)] }, { down: [], up: [C(3, 2)] }),
      stock: [],
      waste: [C(2, 0)],
    };
    expect(rules.validate(state, { type: 'move', from: 't0', to: 'f', count: 1 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.badTarget,
    });
    expect(viewOf(state, { kind: 'seat', seat: 0 }).canAuto).toBe(true);
    state = play(state, { type: 'auto' }, 0).state;
    expect(state.foundations).toEqual([0, 0, 2, 0]);
    expect(state.score).toBe(20);
    expect(rules.validate(state, { type: 'auto' }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.nothingToCollect,
    });
    const back = play(state, { type: 'move', from: 'f2', to: 't1', count: 1 }, 0).state;
    expect(back.foundations[2]).toBe(1);
    expect(back.tableau[1]?.up).toEqual([C(3, 2), C(2, 1)]);
    expect(back.score).toBe(5);
  });

  it('is won when every card reaches the foundations', () => {
    const state: KlondikeState = {
      ...start(),
      tableau: columns({ down: [], up: [C(3, 12)] }),
      stock: [],
      waste: [],
      foundations: [13, 13, 13, 12],
    };
    const done = play(state, { type: 'move', from: 't0', to: 'f', count: 1 }, 0).state;
    expect(rules.status(done)).toMatchObject({
      phase: 'finished',
      result: { reasonKey: 'klondike.result.won', stats: { won: true } },
    });
    expect(rules.activeSeats(done)).toEqual([]);
  });

  it('round-trips through the serializer and passes conformance', () => {
    let state = start(1, 5);
    for (let i = 0; i < 15; i += 1) {
      const action = legalActions(state, 0).find((a) => a.type !== 'draw') ?? legalActions(state, 0)[0];
      if (action) state = play(state, action, 0).state;
    }
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).tableau).toEqual(state.tableau);
    expect(() => serializer.deserialize({ ...(json as object), setup: { draw: 2 } }, 1)).toThrow(
      SerializationError,
    );
    const report = runConformance(definition, { playouts: 1, maxPlies: 1100 });
    expect(report.failures.map((f) => JSON.stringify(f))).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  }, 120_000);
});
