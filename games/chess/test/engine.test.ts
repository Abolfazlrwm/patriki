import { SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  perft,
  play,
  Position,
  rules,
  serializer,
  stateFromFen,
  viewOf,
  type ChessAction,
  type ChessState,
} from '../src/index.js';

const sq = (name: string) => (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);
const mv = (uci: string): ChessAction => {
  const promotion = uci[4] as 'q' | 'r' | 'b' | 'n' | undefined;
  return promotion
    ? { type: 'move', from: sq(uci.slice(0, 2)), to: sq(uci.slice(2, 4)), promotion }
    : { type: 'move', from: sq(uci.slice(0, 2)), to: sq(uci.slice(2, 4)) };
};
const playAll = (state: ChessState, moves: readonly string[]) =>
  moves.reduce((current, uci) => {
    const action = mv(uci);
    expect(rules.validate(current, action, current.turn, { now: 0 }), uci).toEqual({ ok: true });
    return play(current, action).state;
  }, state);
const start = (): ChessState => {
  const state = initialState();
  if (!state) throw new Error('setup');
  return state;
};

describe('chess move generation (perft)', () => {
  it.each([
    ['initial position', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902]],
    [
      'Kiwipete (castling, pins, en passant)',
      'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
      [48, 2039, 97862],
    ],
    [
      'position 3 (en passant edge cases)',
      '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
      [14, 191, 2812, 43238],
    ],
    [
      'position 4 (promotions, checks)',
      'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
      [6, 264, 9467],
    ],
    ['position 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ])('%s matches the published node counts', (_name, fen, counts) => {
    counts.forEach((expected, index) => {
      expect(perft(Position.fromFen(fen), index + 1)).toBe(expected);
    });
  });
});

describe('chess rules', () => {
  it("ends with checkmate (fool's mate) and ranks black first", () => {
    const state = playAll(start(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(state.ending).toBe('checkmate');
    expect(rules.status(state)).toMatchObject({
      phase: 'finished',
      result: {
        outcome: 'decisive',
        placements: [
          { seat: 0, rank: 2 },
          { seat: 1, rank: 1 },
        ],
      },
    });
  });

  it('detects stalemate, insufficient material and the fifty-move rule', () => {
    const realStalemate = playAll(stateFromFen('k7/8/1Q6/8/8/8/8/6K1 w - - 0 1'), ['b6c7']);
    expect(realStalemate.ending).toBe('stalemate');
    const bare = playAll(stateFromFen('8/8/8/8/8/3k4/1q6/K7 w - - 0 1'), ['a1b2']);
    expect(bare.ending).toBe('insufficient-material');
    const fifty = playAll(stateFromFen('k7/8/8/8/8/8/8/K6R w - - 99 80'), ['h1h2']);
    expect(fifty.ending).toBe('fifty-moves');
  });

  it('detects threefold repetition', () => {
    const state = playAll(start(), ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
    expect(state.ending).toBe('repetition');
    expect(rules.status(state)).toMatchObject({ phase: 'finished', result: { outcome: 'draw' } });
  });

  it('supports castling, en passant and promotion with an explicit piece', () => {
    const castled = playAll(stateFromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), ['e1g1', 'e8c8']);
    expect(castled.board[sq('f1')]).toBe(4);
    expect(castled.board[sq('d8')]).toBe(12);
    const ep = playAll(stateFromFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2'), ['e5d6']);
    expect(ep.board[sq('d5')]).toBe(0);
    const pawn = stateFromFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    expect(rules.validate(pawn, mv('a7a8'), 0, { now: 0 })).toMatchObject({ code: ERROR_CODES.promotion });
    expect(playAll(pawn, ['a7a8n']).board[sq('a8')]).toBe(2);
    expect(rules.validate(start(), mv('e2e4q'), 0, { now: 0 })).toMatchObject({ code: ERROR_CODES.illegal });
  });

  it('rejects illegal moves, pinned pieces and the wrong player', () => {
    expect(rules.validate(start(), mv('e2e5'), 0, { now: 0 })).toMatchObject({ code: ERROR_CODES.illegal });
    expect(rules.validate(start(), mv('e7e5'), 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
    const pinned = stateFromFen('4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1');
    expect(rules.validate(pinned, mv('e2d3'), 0, { now: 0 })).toMatchObject({ code: ERROR_CODES.illegal });
    expect(viewOf(start()).legal).toHaveLength(20);
  });

  it('round-trips through the serializer, rejects illegal logs and passes conformance', () => {
    const state = playAll(start(), ['e2e4', 'e7e5', 'g1f3']);
    const json = serializer.serialize(state);
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
    expect(() =>
      serializer.deserialize(
        {
          v: 1,
          setup: null,
          origin: null,
          log: [{ s: 0, a: { type: 'move', from: sq('e2'), to: sq('e5') } }],
        },
        1,
      ),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, {
        playouts: 2,
        maxPlies: 800,
        invalidActions: [
          { type: 'move', from: 0, to: 64 },
          { type: 'move', from: 52, to: 36, promotion: 'k' },
        ],
      }).failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
