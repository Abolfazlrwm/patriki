import { SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  MOVE_LIMIT,
  pawnTargets,
  play,
  rules,
  serializer,
  viewOf,
  type QuoridorState,
} from '../src/index.js';

const ctx = { now: 0 };
const start = (): QuoridorState => {
  const state = initialState();
  if (!state) throw new Error('setup');
  return state;
};
const at = (row: number, column: number) => row * 9 + column;
const slot = (row: number, column: number) => row * 8 + column;

describe('quoridor rules', () => {
  it('starts with pawns at the centre of opposite edges and 10 walls each', () => {
    const state = start();
    expect(state.pawns).toEqual([at(8, 4), at(0, 4)]);
    expect(state.walls).toEqual([10, 10]);
    expect(pawnTargets(state, 0).sort((a, b) => a - b)).toEqual([at(7, 4), at(8, 3), at(8, 5)]);
    expect(viewOf(state, { kind: 'spectator' }).distances).toEqual([8, 8]);
  });

  it('walls block steps, cannot overlap or cross, and must leave a path', () => {
    let state = start();
    // A horizontal wall above the seat-0 pawn (between rows 7 and 8, columns 4-5).
    state = play(state, { type: 'wall', orientation: 'h', slot: slot(7, 4) }, 0).state;
    expect(pawnTargets(state, 0)).not.toContain(at(7, 4));
    expect(rules.validate(state, { type: 'wall', orientation: 'h', slot: slot(7, 4) }, 1, ctx)).toMatchObject(
      { code: ERROR_CODES.badWall },
    );
    expect(rules.validate(state, { type: 'wall', orientation: 'h', slot: slot(7, 5) }, 1, ctx)).toMatchObject(
      { code: ERROR_CODES.badWall },
    );
    expect(rules.validate(state, { type: 'wall', orientation: 'v', slot: slot(7, 4) }, 1, ctx)).toMatchObject(
      { code: ERROR_CODES.badWall },
    );
  });

  it('refuses a wall that cuts a pawn off completely', () => {
    // Seat 1 in the top-left corner: a vertical wall right of rows 0-1 leaves only the way down;
    // a horizontal wall under row 1 (columns 0-1) would close the pocket.
    const base = { ...start(), pawns: [at(8, 4), at(0, 0)] as [number, number] };
    const walled = { ...base, v: base.v.map((_, i) => i === slot(0, 0)) };
    expect(
      rules.validate(walled, { type: 'wall', orientation: 'h', slot: slot(1, 0) }, 0, ctx),
    ).toMatchObject({ code: ERROR_CODES.blocks });
    expect(
      rules.validate(walled, { type: 'wall', orientation: 'h', slot: slot(0, 0) }, 0, ctx),
    ).toMatchObject({ code: ERROR_CODES.badWall });
  });

  it('jumps over a facing pawn, or steps diagonally when a wall is behind it', () => {
    const facing = { ...start(), pawns: [at(5, 4), at(4, 4)] as [number, number] };
    expect(pawnTargets(facing, 0)).toContain(at(3, 4));
    expect(pawnTargets(facing, 0)).not.toContain(at(4, 4));
    const walledBehind = { ...facing, h: facing.h.map((_, i) => i === slot(3, 4)) };
    const targets = pawnTargets(walledBehind, 0);
    expect(targets).not.toContain(at(3, 4));
    expect(targets).toEqual(expect.arrayContaining([at(4, 3), at(4, 5)]));
  });

  it('wins on reaching the far row; runs out of walls; draws at the move limit', () => {
    const near = { ...start(), pawns: [at(1, 4), at(8, 0)] as [number, number] };
    const won = play(near, { type: 'move', to: at(0, 4) }, 0).state;
    expect(won.winner).toBe(0);
    expect(rules.status(won)).toMatchObject({
      result: {
        reasonKey: 'quoridor.result.goal',
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
    const empty = { ...start(), walls: [0, 10] as [number, number] };
    expect(rules.validate(empty, { type: 'wall', orientation: 'h', slot: 0 }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.noWalls,
    });
    const late = { ...start(), moves: MOVE_LIMIT - 1 };
    const drawn = play(late, { type: 'move', to: at(7, 4) }, 0).state;
    expect(rules.status(drawn)).toMatchObject({
      phase: 'finished',
      result: { outcome: 'draw', reasonKey: 'quoridor.result.limit' },
    });
  });

  it('round-trips through the serializer and passes conformance', () => {
    const state = play(
      play(start(), { type: 'move', to: at(7, 4) }, 0).state,
      { type: 'wall', orientation: 'v', slot: 3 },
      1,
    ).state;
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).v).toEqual(state.v);
    expect(() =>
      serializer.deserialize({ ...(json as object), log: [{ s: 0, a: { type: 'move', to: 0 } }] }, 1),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, {
        playouts: 2,
        invalidActions: [
          { type: 'move', to: 81 },
          { type: 'wall', orientation: 'd', slot: 0 },
        ],
      }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
