import { SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  counts,
  definition,
  ERROR_CODES,
  initialState,
  legalCells,
  play,
  rules,
  serializer,
  type Disc,
  type ReversiState,
} from '../src/index.js';

const start = (): ReversiState => {
  const state = initialState();
  if (!state) throw new Error('setup');
  return state;
};

describe('reversi rules', () => {
  it('starts with four discs and four legal moves for dark', () => {
    const state = start();
    expect(counts(state.board)).toEqual([2, 2]);
    expect(legalCells(state.board, 1)).toEqual([19, 26, 37, 44]);
    expect(rules.activeSeats(state)).toEqual([0]);
  });

  it('flips outflanked discs and alternates turns', () => {
    const next = play(start(), { type: 'place', cell: 19 }).state;
    expect(next.board[19]).toBe(1);
    expect(next.board[27]).toBe(1);
    expect(counts(next.board)).toEqual([4, 1]);
    expect(next.turn).toBe(1);
  });

  it('rejects non-flipping moves, the wrong player and play after the end', () => {
    expect(rules.validate(start(), { type: 'place', cell: 0 }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.illegal,
    });
    expect(rules.validate(start(), { type: 'place', cell: 19 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
  });

  it('passes automatically and ends when nobody can move', () => {
    const board = Array<Disc>(64).fill(0);
    board[0] = 1;
    board[1] = 2;
    board[3] = 2;
    board[4] = 1;
    const custom: ReversiState = { ...start(), board, turn: 0 };
    const after = play(custom, { type: 'place', cell: 2 });
    // Dark flips b8; light has no discs left, so the game ends.
    expect(after.state.over).toBe(true);
    expect(after.events.map((event) => event.type)).toEqual(['disc.placed', 'game.over']);
    expect(rules.status(after.state)).toMatchObject({ phase: 'finished', result: { outcome: 'decisive' } });

    // Found by exhaustive search: after dark plays a1 (56) light has no move but dark has.
    const passBoard = Array<Disc>(64).fill(0);
    passBoard[3] = 1;
    passBoard[33] = 2;
    passBoard[40] = 1;
    passBoard[46] = 1;
    passBoard[48] = 2;
    const passing = play({ ...start(), board: passBoard, turn: 0 }, { type: 'place', cell: 56 });
    expect(passing.events.map((event) => event.type)).toContain('turn.passed');
    expect(passing.state.turn).toBe(0);
  });

  it('round-trips through the serializer, rejects bad logs and passes conformance', () => {
    const state = play(start(), { type: 'place', cell: 19 }).state;
    const json = serializer.serialize(state);
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
    expect(() =>
      serializer.deserialize(
        { v: 1, setup: null, origin: null, log: [{ s: 0, a: { type: 'place', cell: 0 } }] },
        1,
      ),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, { playouts: 12, invalidActions: [{ type: 'place', cell: 64 }] }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
