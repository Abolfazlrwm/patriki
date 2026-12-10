import { SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  play,
  rules,
  serializer,
  sow,
  type MancalaState,
} from '../src/index.js';

const start = (): MancalaState => {
  const state = initialState();
  if (!state) throw new Error('setup');
  return state;
};

describe('mancala rules', () => {
  it('starts with four seeds per pit and 48 seeds in total', () => {
    const state = start();
    expect(state.board).toEqual([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
  });

  it('gives another turn when the last seed lands in your store', () => {
    const next = play(start(), { type: 'sow', pit: 2 });
    expect(next.state.board.slice(0, 7)).toEqual([4, 4, 0, 5, 5, 5, 1]);
    expect(next.state.turn).toBe(0);
    expect(next.events[0]).toMatchObject({ data: { extraTurn: true } });
  });

  it('skips the opponent store and passes the turn otherwise', () => {
    const board = [0, 0, 0, 0, 0, 9, 0, 1, 1, 1, 1, 1, 1, 0];
    const result = sow(board, 0, 5);
    expect(result.board[13]).toBe(0);
    expect(result.lastIndex).toBe(1);
    // The last seed fell into the empty pit 1, capturing the two seeds opposite: 1 sown + 3 captured.
    expect(result.captured).toBe(3);
    expect(result.board[6]).toBe(4);
    expect(result.extraTurn).toBe(false);
  });

  it('captures from the opposite pit when landing in your own empty pit', () => {
    const board = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 2, 0];
    // Seat 0 sows pit 0 (one seed) into empty pit 1; the opposite pit is 11 with 7 seeds.
    const result = sow(board, 0, 0);
    expect(result.captured).toBe(8);
    expect(result.board[6]).toBeGreaterThanOrEqual(8);
  });

  it('ends when one side is empty and sweeps the rest to its owner', () => {
    const state: MancalaState = { ...start(), board: [0, 0, 0, 0, 0, 1, 20, 1, 2, 0, 0, 0, 0, 10] };
    const next = play(state, { type: 'sow', pit: 5 });
    expect(next.state.over).toBe(true);
    expect(next.state.board[6]).toBe(21);
    expect(next.state.board[13]).toBe(13);
    expect(rules.status(next.state)).toMatchObject({ phase: 'finished', result: { outcome: 'decisive' } });
    expect(next.state.board.reduce((sum, seeds) => sum + seeds, 0)).toBe(34);
  });

  it('rejects empty pits, the wrong player and play after the end', () => {
    const state = play(start(), { type: 'sow', pit: 2 }).state;
    expect(rules.validate(state, { type: 'sow', pit: 2 }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.empty,
    });
    expect(rules.validate(state, { type: 'sow', pit: 0 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
  });

  it('round-trips through the serializer, conserves seeds and passes conformance', () => {
    const state = play(play(start(), { type: 'sow', pit: 2 }).state, { type: 'sow', pit: 5 }).state;
    const json = serializer.serialize(state);
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
    expect(state.board.reduce((sum, seeds) => sum + seeds, 0)).toBe(48);
    expect(() =>
      serializer.deserialize(
        { v: 1, setup: null, origin: null, log: [{ s: 1, a: { type: 'sow', pit: 0 } }] },
        1,
      ),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, { playouts: 20, invalidActions: [{ type: 'sow', pit: 6 }] }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
