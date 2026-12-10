import { makeCard, rngOrigin, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  capacity,
  definition,
  ERROR_CODES,
  initialState,
  legalActions,
  play,
  rules,
  serializer,
  viewOf,
  type FreecellState,
} from '../src/index.js';

const ctx = { now: 0 };
const seed = (n: number) => n.toString(16).padStart(64, '0');
const start = (n = 1): FreecellState => {
  const state = initialState({}, rngOrigin(seed(n)));
  if (!state) throw new Error('setup');
  return state;
};
const C = (suit: number, rank: number) => makeCard(suit, rank);
const cols = (...list: number[][]) => [...list, ...Array.from({ length: 8 - list.length }, () => [])];

describe('freecell rules', () => {
  it('deals all 52 cards face up into four columns of 7 and four of 6', () => {
    const state = start();
    expect(state.cascades.map((c) => c.length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6]);
    expect(new Set(state.cascades.flat()).size).toBe(52);
  });

  it('limits run moves by free cells and empty columns', () => {
    const base: FreecellState = {
      ...start(),
      cascades: cols(
        [C(3, 9), C(2, 8), C(0, 7), C(1, 6)],
        [C(0, 10)],
        [C(0, 1)],
        [C(0, 2)],
        [C(0, 3)],
        [C(0, 4)],
        [C(0, 5)],
        [C(1, 1)],
      ),
    };
    expect(capacity(base, false)).toBe(5);
    // 10♠ 9♥ 8♣ 7♦ (4 cards) onto J♣? Black on black: rejected.
    expect(rules.validate(base, { type: 'move', from: 'c0', to: 'c1', count: 4 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.badTarget,
    });
    const fullCells: FreecellState = {
      ...base,
      cells: [C(1, 2), C(1, 3), C(1, 4), null],
      cascades: cols(
        [C(3, 9), C(2, 8), C(0, 7), C(1, 6)],
        [C(1, 10)],
        [C(0, 1)],
        [C(0, 2)],
        [C(0, 3)],
        [C(0, 4)],
        [C(0, 5)],
        [C(1, 7)],
      ),
    };
    expect(capacity(fullCells, false)).toBe(2);
    expect(rules.validate(fullCells, { type: 'move', from: 'c0', to: 'c1', count: 4 }, 0, ctx)).toMatchObject(
      { code: ERROR_CODES.tooMany },
    );
    const roomy: FreecellState = { ...fullCells, cells: [null, null, null, null] };
    const moved = play(roomy, { type: 'move', from: 'c0', to: 'c1', count: 4 }, 0).state;
    expect(moved.cascades[1]).toEqual([C(1, 10), C(3, 9), C(2, 8), C(0, 7), C(1, 6)]);
    expect(moved.cascades[0]).toEqual([]);
    // Moving into the now-empty column does not count that column.
    expect(capacity(moved, true)).toBe(5);
  });

  it('uses free cells and builds foundations by suit', () => {
    let state: FreecellState = {
      ...start(),
      cascades: cols([C(2, 1), C(2, 0)], [C(0, 5)]),
      cells: [C(1, 4), C(1, 5), C(1, 6), null],
    };
    state = play(state, { type: 'move', from: 'c1', to: 'r', count: 1 }, 0).state;
    expect(state.cells).toEqual([C(1, 4), C(1, 5), C(1, 6), C(0, 5)]);
    expect(rules.validate(state, { type: 'move', from: 'c0', to: 'r', count: 1 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.cellsFull,
    });
    expect(rules.validate(state, { type: 'move', from: 'c0', to: 'f', count: 2 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.badRun,
    });
    state = play(state, { type: 'auto' }, 0).state;
    expect(state.foundations).toEqual([0, 0, 2, 0]);
    expect(viewOf(state, { kind: 'seat', seat: 0 }).score).toBe(20);
  });

  it('is won when every card is on the foundations', () => {
    const state: FreecellState = {
      ...start(),
      cascades: cols([C(3, 12)]),
      cells: [null, null, null, null],
      foundations: [13, 13, 13, 12],
    };
    const done = play(state, { type: 'auto' }, 0).state;
    expect(rules.status(done)).toMatchObject({
      phase: 'finished',
      result: { reasonKey: 'freecell.result.won', stats: { won: true, score: 520 } },
    });
  });

  it('round-trips through the serializer and passes conformance', () => {
    let state = start(4);
    for (let i = 0; i < 10; i += 1) {
      const action = legalActions(state, 0)[0];
      if (action) state = play(state, action, 0).state;
    }
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).cascades).toEqual(state.cascades);
    expect(() => serializer.deserialize({ ...(json as object), setup: { x: 1 } }, 1)).toThrow(
      SerializationError,
    );
    const report = runConformance(definition, { playouts: 1, maxPlies: 1100 });
    expect(report.failures.map((f) => JSON.stringify(f))).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  }, 120_000);
});
