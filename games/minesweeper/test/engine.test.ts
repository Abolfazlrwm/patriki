import { rngOrigin, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  adjacentMines,
  definition,
  ERROR_CODES,
  FLAG,
  HIDDEN,
  initialState,
  MINE,
  neighbours,
  play,
  rules,
  serializer,
  viewOf,
  type MinesweeperState,
} from '../src/index.js';

const ctx = { now: 0 };
const start = (rows = 9, columns = 9, mines = 10, seed = '4d'.repeat(32)): MinesweeperState => {
  const state = initialState({ rows, columns, mines }, rngOrigin(seed));
  if (!state) throw new Error('setup');
  return state;
};

describe('minesweeper rules', () => {
  it('places mines on the first reveal, away from it, deterministically', () => {
    const state = start();
    expect(state.mines).toBeNull();
    const first = play(state, { type: 'reveal', cell: 40 }).state;
    expect(first.mines).toHaveLength(10);
    const safe = new Set([40, ...neighbours(9, 9, 40)]);
    expect(first.mines?.some((cell) => safe.has(cell))).toBe(false);
    expect(play(start(), { type: 'reveal', cell: 40 }).state.mines).toEqual(first.mines);
    // The first reveal has no adjacent mines, so it opens a region.
    expect(first.revealed.filter(Boolean).length).toBeGreaterThan(1);
    expect(initialState({ rows: 5, columns: 5, mines: 20 }, rngOrigin('4d'.repeat(32)))).toBeNull();
  });

  it('never shows hidden mines while playing, and shows them after a loss', () => {
    let state = play(start(), { type: 'reveal', cell: 0 }).state;
    const view = viewOf(state, { kind: 'seat', seat: 0 });
    expect(view.cells.includes(MINE)).toBe(false);
    const mine = state.mines?.[0] ?? 0;
    state = play(state, { type: 'reveal', cell: mine }).state;
    expect(state.phase).toBe('lost');
    const after = viewOf(state, { kind: 'seat', seat: 0 });
    expect(after.cells.filter((code) => code === MINE)).toHaveLength(9);
    expect(rules.status(state)).toMatchObject({
      phase: 'finished',
      result: { reasonKey: 'minesweeper.result.exploded', stats: { won: false } },
    });
    expect(rules.validate(state, { type: 'reveal', cell: 1 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.finished,
    });
  });

  it('flags block reveals, numbers chord when their flags are complete, and clearing all safe squares wins', () => {
    let state = play(start(), { type: 'reveal', cell: 40 }).state;
    const mines = new Set(state.mines);
    const hidden = state.revealed
      .map((shown, cell) => (!shown && !mines.has(cell) ? cell : -1))
      .filter((cell) => cell >= 0);
    const someMine = state.mines?.[0] ?? 0;
    state = play(state, { type: 'flag', cell: someMine }).state;
    expect(viewOf(state, { kind: 'seat', seat: 0 }).cells[someMine]).toBe(FLAG);
    expect(rules.validate(state, { type: 'reveal', cell: someMine }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.flagged,
    });
    expect(rules.validate(state, { type: 'reveal', cell: 40 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.revealed,
    });
    // A revealed number next to an unflagged mine cannot chord.
    const number = state.revealed.findIndex(
      (shown, cell) =>
        shown &&
        adjacentMines(state, mines, cell) > 0 &&
        neighbours(9, 9, cell).some((n) => mines.has(n) && !state.flags[n]),
    );
    if (number >= 0)
      expect(rules.validate(state, { type: 'chord', cell: number }, 0, ctx)).toMatchObject({
        code: ERROR_CODES.chord,
      });
    for (const cell of hidden) {
      if (!state.revealed[cell]) state = play(state, { type: 'reveal', cell }).state;
    }
    expect(state.phase).toBe('won');
    expect(rules.status(state)).toMatchObject({
      result: { reasonKey: 'minesweeper.result.cleared', stats: { won: true } },
    });
  });

  it('chords: opens the neighbours of a satisfied number', () => {
    let state = play(start(9, 9, 10, '51'.repeat(32)), { type: 'reveal', cell: 40 }).state;
    const mines = new Set(state.mines);
    const candidate = state.revealed.findIndex(
      (shown, cell) =>
        shown &&
        adjacentMines(state, mines, cell) > 0 &&
        neighbours(9, 9, cell).some((n) => !state.revealed[n] && !mines.has(n)),
    );
    expect(candidate).toBeGreaterThanOrEqual(0);
    for (const n of neighbours(9, 9, candidate))
      if (mines.has(n)) state = play(state, { type: 'flag', cell: n }).state;
    expect(rules.validate(state, { type: 'chord', cell: candidate }, 0, ctx)).toEqual({ ok: true });
    const after = play(state, { type: 'chord', cell: candidate }).state;
    expect(neighbours(9, 9, candidate).every((n) => after.revealed[n] || mines.has(n))).toBe(true);
    expect(viewOf(after, { kind: 'seat', seat: 0 }).cells.includes(HIDDEN)).toBe(true);
  });

  it('round-trips through the serializer and passes conformance', () => {
    const state = play(play(start(), { type: 'reveal', cell: 40 }).state, { type: 'flag', cell: 0 }).state;
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).mines).toEqual(state.mines);
    expect(() =>
      serializer.deserialize({ ...(json as object), setup: { rows: 9, columns: 9, mines: 99 } }, 1),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, {
        playouts: 3,
        invalidActions: [{ type: 'reveal', cell: 81 }, { type: 'boom' }],
      }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
