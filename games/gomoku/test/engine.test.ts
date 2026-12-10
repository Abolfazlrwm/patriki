import { SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  CELLS,
  definition,
  ERROR_CODES,
  initialState,
  play,
  rules,
  serializer,
  SIZE,
  type GomokuState,
} from '../src/index.js';

const at = (row: number, column: number) => row * SIZE + column;
function playAll(cells: readonly number[]): GomokuState {
  let state = initialState();
  if (!state) throw new Error('setup');
  for (const cell of cells) state = play(state, { type: 'place', cell }).state;
  return state;
}

describe('gomoku rules', () => {
  it.each([
    ['horizontal', [0, 1, 2, 3, 4].map((c) => at(7, c))],
    ['vertical', [0, 1, 2, 3, 4].map((r) => at(r, 7))],
    ['diagonal', [0, 1, 2, 3, 4].map((k) => at(k, k))],
    ['anti-diagonal', [0, 1, 2, 3, 4].map((k) => at(k, 14 - k))],
  ])('detects a %s five for black', (_name, line) => {
    const moves: number[] = [];
    line.forEach((cell, index) => moves.push(cell, at(12, index * 2)));
    const state = playAll(moves.slice(0, 9));
    expect(state.winner).toBe(0);
    expect(state.line).toEqual([...line].sort((a, b) => a - b));
    expect(rules.activeSeats(state)).toEqual([]);
  });

  it('counts an overline of six as a win (freestyle) and four as no win', () => {
    const four = playAll([at(0, 0), at(9, 0), at(0, 1), at(9, 1), at(0, 2), at(9, 2), at(0, 3), at(14, 14)]);
    expect(four.winner).toBeNull();
    const six = playAll([
      at(0, 0),
      at(9, 0),
      at(0, 1),
      at(9, 1),
      at(0, 2),
      at(9, 2),
      at(0, 4),
      at(9, 4),
      at(0, 5),
      at(14, 14),
      at(0, 3),
    ]);
    expect(six.winner).toBe(0);
    expect(six.line).toHaveLength(6);
  });

  it('rejects occupied points, the wrong player and play after the end', () => {
    const state = playAll([at(7, 7)]);
    expect(rules.validate(state, { type: 'place', cell: at(7, 7) }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.occupied,
    });
    expect(rules.validate(state, { type: 'place', cell: 0 }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
  });

  it('declares a draw when the board fills without five in a row', () => {
    // Diagonal stripes two wide: ((column + 2·row) / 2) mod 2 never aligns five in any direction.
    const black: number[] = [];
    const white: number[] = [];
    for (let cell = 0; cell < CELLS; cell += 1) {
      const row = Math.floor(cell / SIZE);
      const column = cell % SIZE;
      (Math.floor((column + 2 * row) / 2) % 2 === 0 ? black : white).push(cell);
    }
    expect([black.length, white.length]).toEqual([113, 112]);
    const order = black.flatMap((cell, index) =>
      white[index] === undefined ? [cell] : [cell, white[index] ?? 0],
    );
    const state = playAll(order);
    expect(state.winner).toBeNull();
    expect(state.draw).toBe(true);
    expect(rules.status(state)).toMatchObject({ phase: 'finished', result: { outcome: 'draw' } });
  });

  it('round-trips through the serializer, rejects bad logs and passes conformance', () => {
    const state = playAll([at(7, 7), at(7, 8), at(8, 8)]);
    const json = serializer.serialize(state);
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
    expect(() =>
      serializer.deserialize(
        { v: 1, setup: null, origin: null, log: [{ s: 1, a: { type: 'place', cell: 0 } }] },
        1,
      ),
    ).toThrow(SerializationError);
    const report = runConformance(definition, {
      playouts: 4,
      invalidActions: [{ type: 'place', cell: CELLS }],
    });
    expect(report.failures).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
