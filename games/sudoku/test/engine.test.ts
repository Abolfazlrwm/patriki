import { rngOrigin, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  conflictsOf,
  countSolutions,
  definition,
  ERROR_CODES,
  initialState,
  PEERS,
  play,
  rules,
  serializer,
  viewOf,
  type SudokuState,
} from '../src/index.js';

const ctx = { now: 0 };
const start = (clues = 40, seed = '5d'.repeat(32)): SudokuState => {
  const state = initialState({ clues }, rngOrigin(seed));
  if (!state) throw new Error('setup');
  return state;
};

describe('sudoku rules', () => {
  it('generates a valid solution and a puzzle with exactly one solution at every level', () => {
    for (const clues of [40, 32, 26] as const) {
      const state = start(clues, (clues + 10).toString(16).repeat(32).slice(0, 64));
      expect(conflictsOf(state.solution)).toEqual([]);
      expect(state.solution.every((digit) => digit >= 1 && digit <= 9)).toBe(true);
      expect(state.givens.every((digit, cell) => digit === 0 || digit === state.solution[cell])).toBe(true);
      expect(countSolutions(state.givens)).toBe(1);
      const given = state.givens.filter(Boolean).length;
      expect(given).toBeGreaterThanOrEqual(clues);
      expect(given).toBeLessThanOrEqual(clues + 8);
    }
    expect(start()).toEqual(start());
    expect(PEERS[0]).toHaveLength(20);
    expect(initialState({ clues: 17 }, rngOrigin('5d'.repeat(32)))).toBeNull();
  });

  it('never exposes the solution, protects givens and flags conflicts', () => {
    const state = start();
    const view = viewOf(state, { kind: 'seat', seat: 0 });
    expect(JSON.stringify(view)).not.toContain('solution');
    const given = state.givens.findIndex(Boolean);
    const empty = state.givens.findIndex((digit) => digit === 0);
    expect(rules.validate(state, { type: 'place', cell: given, digit: 1 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.given,
    });
    expect(rules.validate(state, { type: 'clear', cell: empty }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.empty,
    });
    // Placing a digit that already appears among the square's peers is allowed but highlighted.
    const peerDigit =
      (PEERS[empty] ?? []).map((peer) => state.givens[peer] ?? 0).find((digit) => digit !== 0) ?? 1;
    const conflicted = play(state, { type: 'place', cell: empty, digit: peerDigit }).state;
    expect(viewOf(conflicted, { kind: 'seat', seat: 0 }).conflicts).toContain(empty);
    const cleared = play(conflicted, { type: 'clear', cell: empty }).state;
    expect(cleared.entries[empty]).toBe(0);
  });

  it('is solved exactly when the grid equals the solution', () => {
    let state = start();
    const empties = state.givens.flatMap((digit, cell) => (digit === 0 ? [cell] : []));
    for (const [index, cell] of empties.entries()) {
      expect(state.solved).toBe(false);
      state = play(state, { type: 'place', cell, digit: state.solution[cell] ?? 1 }).state;
      if (index === empties.length - 1) expect(state.solved).toBe(true);
    }
    expect(rules.status(state)).toMatchObject({
      phase: 'finished',
      result: { reasonKey: 'sudoku.result.solved', stats: { won: true } },
    });
    expect(rules.activeSeats(state)).toEqual([]);
  });

  it('round-trips through the serializer and passes conformance', () => {
    const state = start();
    const cell = state.givens.findIndex((digit) => digit === 0);
    const moved = play(state, { type: 'place', cell, digit: 5 }).state;
    const json = serializer.serialize(moved);
    expect(serializer.deserialize(json, 1).entries).toEqual(moved.entries);
    expect(() => serializer.deserialize({ ...(json as object), setup: { clues: 10 } }, 1)).toThrow(
      SerializationError,
    );
    expect(
      runConformance(definition, {
        playouts: 1,
        invalidActions: [
          { type: 'place', cell: 0, digit: 0 },
          { type: 'place', cell: 81, digit: 1 },
        ],
      }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
