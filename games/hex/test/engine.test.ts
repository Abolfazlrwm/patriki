import { SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  connectionDistance,
  definition,
  ERROR_CODES,
  initialState,
  play,
  rules,
  serializer,
  viewOf,
  winningChain,
  type HexState,
} from '../src/index.js';

const ctx = { now: 0 };
const start = (size = 7): HexState => {
  const state = initialState({ size });
  if (!state) throw new Error('setup');
  return state;
};
const placeAll = (state: HexState, cells: number[]) =>
  cells.reduce((current, cell) => play(current, { type: 'place', cell }, current.turn).state, state);

describe('hex rules', () => {
  it('red wins with a top-to-bottom chain and the chain is reported', () => {
    // Red plays column 0 (cells 0, 7, 14, ...); blue plays column 3 rows 0-5.
    const moves: number[] = [];
    for (let row = 0; row < 7; row += 1) {
      moves.push(row * 7);
      if (row < 6) moves.push(row * 7 + 3);
    }
    const state = placeAll(start(), moves);
    expect(state.winner).toBe(0);
    expect(state.chain).toHaveLength(7);
    expect(rules.status(state)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
    expect(rules.validate(state, { type: 'place', cell: 6 }, 1, ctx)).toMatchObject({
      code: ERROR_CODES.finished,
    });
  });

  it('blue wins left to right; hexagonal adjacency includes the two diagonals', () => {
    const board = Array.from({ length: 49 }, () => -1);
    // A blue chain stepping up-right diagonally from (3,0) to (0,3), then along row 0.
    for (const cell of [21, 15, 9, 3, 4, 5, 6]) board[cell] = 1;
    expect(winningChain(7, board, 1).length).toBeGreaterThan(0);
    expect(connectionDistance(7, board, 1)).toBe(0);
    expect(
      connectionDistance(
        7,
        Array.from({ length: 49 }, () => -1),
        0,
      ),
    ).toBe(7);
  });

  it('validates turns and occupancy and applies the swap rule once', () => {
    const state = start();
    expect(rules.validate(state, { type: 'place', cell: 0 }, 1, ctx)).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
    expect(rules.validate(state, { type: 'swap' }, 0, ctx)).toMatchObject({ code: ERROR_CODES.noSwap });
    const opened = play(state, { type: 'place', cell: 1 * 7 + 2 }, 0).state;
    expect(rules.validate(opened, { type: 'place', cell: 9 }, 1, ctx)).toMatchObject({
      code: ERROR_CODES.occupied,
    });
    expect(viewOf(opened, { kind: 'seat', seat: 1 }).canSwap).toBe(true);
    const swapped = play(opened, { type: 'swap' }, 1).state;
    expect(swapped.board[2 * 7 + 1]).toBe(1);
    expect(swapped.board.filter((value) => value !== -1)).toHaveLength(1);
    expect(swapped.turn).toBe(0);
    expect(
      rules.validate(play(swapped, { type: 'place', cell: 0 }, 0).state, { type: 'swap' }, 1, ctx),
    ).toMatchObject({ code: ERROR_CODES.noSwap });
  });

  it('round-trips through the serializer and passes conformance (never a draw)', () => {
    const state = placeAll(start(), [24, 25, 17]);
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).board).toEqual(state.board);
    expect(() => serializer.deserialize({ ...(json as object), setup: { size: 8 } }, 1)).toThrow(
      SerializationError,
    );
    expect(
      runConformance(definition, { playouts: 5, invalidActions: [{ type: 'place', cell: 121 }] }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
