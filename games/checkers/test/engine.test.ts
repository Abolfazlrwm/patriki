import { SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  DRAW_PLIES,
  ERROR_CODES,
  initialState,
  legalMoves,
  play,
  rules,
  serializer,
  type CheckersState,
  type Piece,
} from '../src/index.js';

const sq = (name: string) => (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);
const empty = (): Piece[] => Array<Piece>(64).fill(0);
const start = (): CheckersState => {
  const state = initialState();
  if (!state) throw new Error('setup');
  return state;
};
const custom = (pieces: Readonly<Record<string, Piece>>, turn: 0 | 1 = 0): CheckersState => {
  const board = empty();
  for (const [name, piece] of Object.entries(pieces)) board[sq(name)] = piece;
  return { ...start(), board, turn };
};

describe('checkers rules', () => {
  it('starts with 12 men each and seven opening moves for dark', () => {
    const state = start();
    expect(state.board.filter((p) => p === 1)).toHaveLength(12);
    expect(state.board.filter((p) => p === 3)).toHaveLength(12);
    expect(legalMoves(state.board, 0)).toHaveLength(7);
  });

  it('forces a capture when one exists', () => {
    const state = custom({ c3: 1, d4: 3, h2: 1, a7: 3 });
    const moves = legalMoves(state.board, 0);
    expect(moves).toEqual([[sq('c3'), sq('e5')]]);
    expect(rules.validate(state, { type: 'move', path: [sq('h2'), sq('g3')] }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.illegal,
    });
  });

  it('requires completing a multi-jump and removes every captured piece', () => {
    const state = custom({ a1: 1, b2: 3, d4: 3, h8: 3 });
    expect(legalMoves(state.board, 0)).toEqual([[sq('a1'), sq('c3'), sq('e5')]]);
    const next = play(state, { type: 'move', path: [sq('a1'), sq('c3'), sq('e5')] });
    expect(next.state.board[sq('b2')]).toBe(0);
    expect(next.state.board[sq('d4')]).toBe(0);
    expect(next.events[0]).toMatchObject({ data: { captured: [sq('b2'), sq('d4')] } });
  });

  it('crowns a man on the far row and ends its move there', () => {
    const state = custom({ b6: 1, c7: 3, e7: 3, h2: 3 });
    // b6xd8 crowns; a further jump d8xf6 over e7 would be available to a king, but the move ends.
    expect(legalMoves(state.board, 0)).toEqual([[sq('b6'), sq('d8')]]);
    const next = play(state, { type: 'move', path: [sq('b6'), sq('d8')] }).state;
    expect(next.board[sq('d8')]).toBe(2);
  });

  it('lets kings move backwards and ends the game when a player has no move', () => {
    const state = custom({ d4: 2, h8: 3 });
    expect(legalMoves(state.board, 0).length).toBe(4);
    const blocked = custom({ a1: 1, b2: 3, c3: 3 }, 1);
    // Light men move down the board: b2 is blocked by a1 but may go to c1.
    expect(legalMoves(blocked.board, 1)).toContainEqual([sq('b2'), sq('c1')]);
    const last = play(custom({ e3: 1, f4: 3 }), { type: 'move', path: [sq('e3'), sq('g5')] });
    expect(last.state.over).toBe(true);
    expect(rules.status(last.state)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
  });

  it('draws after 80 quiet plies of king moves', () => {
    let state = custom({ a1: 2, h8: 4 });
    const shuttle = [
      [sq('a1'), sq('b2')],
      [sq('h8'), sq('g7')],
      [sq('b2'), sq('a1')],
      [sq('g7'), sq('h8')],
    ];
    for (let ply = 0; ply < DRAW_PLIES; ply += 1)
      state = play(state, { type: 'move', path: shuttle[ply % 4] ?? [] }).state;
    expect(state.over).toBe(true);
    expect(rules.status(state)).toMatchObject({ phase: 'finished', result: { outcome: 'draw' } });
  });

  it('round-trips, rejects bad logs and passes conformance', () => {
    const state = play(start(), { type: 'move', path: legalMoves(start().board, 0)[0] ?? [] }).state;
    const json = serializer.serialize(state);
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
    expect(() =>
      serializer.deserialize(
        { v: 1, setup: null, origin: null, log: [{ s: 0, a: { type: 'move', path: [0, 9] } }] },
        1,
      ),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, {
        playouts: 6,
        maxPlies: 600,
        invalidActions: [
          { type: 'move', path: [0] },
          { type: 'move', path: [40, 32] },
        ],
      }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
