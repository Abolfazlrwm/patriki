import { rngOrigin, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  movableDirections,
  play,
  rules,
  serializer,
  slide,
  viewOf,
  type Merge2048State,
} from '../src/index.js';

const ctx = { now: 0 };
const start = (target = 2048, seed = '20'.repeat(32)): Merge2048State => {
  const state = initialState({ target }, rngOrigin(seed));
  if (!state) throw new Error('setup');
  return state;
};
const withBoard = (board: number[], extra: Partial<Merge2048State> = {}): Merge2048State => ({
  ...start(),
  board,
  ...extra,
});

describe('2048 rules', () => {
  it('starts with two tiles of 2 or 4, deterministically from the seed', () => {
    const state = start();
    const tiles = state.board.filter((value) => value !== 0);
    expect(tiles).toHaveLength(2);
    expect(tiles.every((value) => value === 2 || value === 4)).toBe(true);
    expect(start()).toEqual(state);
    expect(initialState({ target: 100 }, rngOrigin('20'.repeat(32)))).toBeNull();
  });

  it('merges each pair once per move and scores the merged values', () => {
    expect(slide([2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'left')).toMatchObject({
      board: [4, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      gained: 8,
    });
    expect(slide([4, 4, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'left').board.slice(0, 4)).toEqual([
      8, 8, 0, 0,
    ]);
    expect(slide([2, 0, 2, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'right').board.slice(0, 4)).toEqual([
      0, 0, 4, 4,
    ]);
    const column = [2, 0, 0, 0, 2, 0, 0, 0, 4, 0, 0, 0, 4, 0, 0, 0];
    expect(slide(column, 'down').board.filter((_, i) => i % 4 === 0)).toEqual([0, 0, 4, 8]);
  });

  it('rejects moves that change nothing and spawns one tile after a move', () => {
    const blocked = withBoard([2, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(rules.validate(blocked, { type: 'slide', direction: 'left' }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.noChange,
    });
    expect(rules.validate(blocked, { type: 'slide', direction: 'up' }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.noChange,
    });
    const after = play(blocked, { type: 'slide', direction: 'right' }).state;
    expect(after.board.filter((value) => value !== 0)).toHaveLength(3);
    expect(after.moves).toBe(1);
  });

  it('wins on the target tile and loses when stuck', () => {
    const near = withBoard([1024, 1024, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const won = play(near, { type: 'slide', direction: 'left' }).state;
    expect(won.won).toBe(true);
    expect(rules.status(won)).toMatchObject({
      phase: 'finished',
      result: { reasonKey: 'merge-2048.result.reached', stats: { won: true, score: 2048 } },
    });
    expect(rules.validate(won, { type: 'slide', direction: 'right' }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.finished,
    });
    // Sliding the last row right leaves exactly one free square (bottom-left); whichever tile
    // spawns there (2 or 4), no merge is possible afterwards, so the game is lost.
    const almost = withBoard([2, 4, 2, 4, 4, 2, 4, 2, 8, 4, 2, 4, 16, 32, 64, 0]);
    expect(movableDirections(almost.board)).toContain('right');
    const after = play(almost, { type: 'slide', direction: 'right' }).state;
    expect(movableDirections(after.board)).toEqual([]);
    expect(after.over).toBe(true);
    expect(rules.status(after)).toMatchObject({
      result: { reasonKey: 'merge-2048.result.stuck', stats: { won: false } },
    });
    expect(rules.activeSeats(won)).toEqual([]);
  });

  it('plays a random game to the end, round-trips through the serializer and passes conformance', () => {
    let state = start(512, '33'.repeat(32));
    for (let step = 0; step < 3000 && !state.over; step += 1) {
      const options = movableDirections(state.board);
      state = play(state, { type: 'slide', direction: options[step % options.length] ?? 'left' }).state;
    }
    expect(state.over).toBe(true);
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).board).toEqual(state.board);
    expect(() => serializer.deserialize({ ...(json as object), setup: { target: 3 } }, 1)).toThrow(
      SerializationError,
    );
    expect(viewOf(state, { kind: 'seat', seat: 0 }).options).toEqual([]);
    expect(
      runConformance(definition, {
        playouts: 2,
        config: { target: 512 },
        invalidActions: [{ type: 'slide', direction: 'diagonal' }],
      }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
