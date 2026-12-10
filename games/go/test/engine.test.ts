import { SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  areaScore,
  definition,
  ERROR_CODES,
  initialState,
  KOMI,
  moveLimit,
  play,
  rules,
  serializer,
  viewOf,
  type GoAction,
  type GoState,
} from '../src/index.js';

const ctx = { now: 0 };
const start = (size = 9): GoState => {
  const state = initialState({ size });
  if (!state) throw new Error('setup');
  return state;
};
const move = (point: number | 'pass'): GoAction =>
  point === 'pass' ? { type: 'pass' } : { type: 'place', point };
const playAll = (state: GoState, moves: readonly (number | 'pass')[]) =>
  moves.reduce((current, next) => {
    const action = move(next);
    expect(rules.validate(current, action, current.turn, ctx)).toEqual({ ok: true });
    return play(current, action, current.turn).state;
  }, state);

describe('go rules', () => {
  it('captures a stone without liberties and counts it', () => {
    const state = playAll(start(), [0, 1, 'pass', 9]);
    expect(state.board[0]).toBe(-1);
    expect(state.captures).toEqual([0, 1]);
    expect(viewOf(state, { kind: 'seat', seat: 0 }).last).toBe(9);
  });

  it('rejects occupied points, wrong turns, suicide and bad points', () => {
    const state = playAll(start(), [1, 'pass', 9]);
    expect(rules.validate(state, move(1), 1, ctx)).toMatchObject({ code: ERROR_CODES.occupied });
    expect(rules.validate(state, move(5), 0, ctx)).toMatchObject({ code: ERROR_CODES.notYourTurn });
    // White at the corner between two black stones has no liberties and captures nothing.
    expect(rules.validate(state, move(0), 1, ctx)).toMatchObject({ code: ERROR_CODES.suicide });
    expect(rules.validate(state, move(81), 1, ctx)).toMatchObject({ code: ERROR_CODES.bad });
    expect(viewOf(state, { kind: 'seat', seat: 1 }).forbidden).toContain(0);
    expect(rules.legalActions?.(state, 1)).not.toContainEqual(move(0));
  });

  it('forbids recapturing a ko immediately (positional superko) but allows it later', () => {
    // Black 1, 9, 19 and White 2, 12, 20 surround points 10 and 11.
    let state = playAll(start(), [1, 2, 9, 12, 19, 20, 'pass', 10, 11]);
    expect(state.board[10]).toBe(-1);
    expect(state.captures[0]).toBe(1);
    expect(rules.validate(state, move(10), 1, ctx)).toMatchObject({ code: ERROR_CODES.superko });
    // After a move elsewhere by both sides the position is new and the recapture is legal.
    state = playAll(state, [70, 80]);
    expect(state.board[11]).toBe(0);
    expect(rules.validate(state, move(10), 1, ctx)).toEqual({ ok: true });
    expect(play(state, move(10), 1).state.board[11]).toBe(-1);
  });

  it('two passes end the game; area scoring with komi decides the winner', () => {
    const empty = playAll(start(), ['pass', 'pass']);
    expect(empty.over).toBe(true);
    expect(areaScore(9, empty.board)).toEqual([0, KOMI]);
    expect(rules.status(empty)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 2 },
          { seat: 1, rank: 1 },
        ],
      },
    });
    expect(rules.validate(empty, move(3), 0, ctx)).toMatchObject({ code: ERROR_CODES.finished });
    const oneStone = playAll(start(), [40, 'pass', 'pass']);
    expect(areaScore(9, oneStone.board)).toEqual([81, KOMI]);
    expect(rules.status(oneStone)).toMatchObject({
      result: {
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
    // A pass followed by a stone resets the pass count.
    const resumed = playAll(start(), ['pass', 40]);
    expect(resumed.passes).toBe(0);
    expect(resumed.over).toBe(false);
  });

  it('splits territory between colours and ignores mixed regions', () => {
    const board = Array.from({ length: 81 }, () => -1);
    for (let row = 0; row < 9; row += 1) {
      board[row * 9 + 3] = 0;
      board[row * 9 + 5] = 1;
    }
    // Black: column 3 plus columns 0-2; White: column 5 plus columns 6-8; column 4 is shared (neutral).
    expect(areaScore(9, board)).toEqual([36, 36 + KOMI]);
  });

  it('ends after the move limit', () => {
    expect(moveLimit(9)).toBe(243);
    const almost: GoState = { ...start(), moves: 242 };
    expect(play(almost, move(40), 0).state.over).toBe(true);
    expect(play({ ...start(), moves: 241 }, move(40), 0).state.over).toBe(false);
  });

  it('round-trips through the serializer and passes conformance', () => {
    const state = playAll(start(), [1, 2, 9, 12, 19, 20, 'pass', 10, 11]);
    const json = serializer.serialize(state);
    const restored = serializer.deserialize(json, 1);
    expect(restored.board).toEqual(state.board);
    expect(restored.history).toEqual(state.history);
    expect(() => serializer.deserialize({ ...(json as object), setup: { size: 10 } }, 1)).toThrow(
      SerializationError,
    );
    expect(start(13).board).toHaveLength(169);
    expect(
      runConformance(definition, { playouts: 1, invalidActions: [{ type: 'place', point: 81 }] }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  }, 60_000);
});
