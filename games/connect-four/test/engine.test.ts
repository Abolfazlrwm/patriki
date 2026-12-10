import { createSession, replayActions, SerializationError, stateHash } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  COLUMNS,
  definition,
  ERROR_CODES,
  initialState,
  playColumn,
  RESULT_KEYS,
  ROWS,
  rules,
  serializer,
  viewOf,
  type ConnectFourState,
} from '../src/index.js';

const PLAYERS = [
  { seat: 0, ref: 'local:a', kind: 'human', displayName: 'A' },
  { seat: 1, ref: 'local:b', kind: 'human', displayName: 'B' },
] as const;
const SEED = '0'.repeat(64);

function playAll(columns: readonly number[]): ConnectFourState {
  return columns.reduce((state, column) => playColumn(state, column).state, initialState());
}

describe('connect-four rules', () => {
  it('drops discs to the lowest free row and alternates turns', () => {
    const state = playAll([3, 3]);
    expect(state.board[0 * COLUMNS + 3]).toBe(1);
    expect(state.board[1 * COLUMNS + 3]).toBe(2);
    expect(state.turn).toBe(0);
    expect(viewOf(state).lastMove).toEqual({ column: 3, row: 1 });
  });

  it.each([
    ['horizontal', [0, 0, 1, 1, 2, 2, 3], [0, 1, 2, 3]],
    ['vertical', [6, 5, 6, 5, 6, 5, 6], [6, 13, 20, 27]],
    ['diagonal up-right', [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3], [0, 8, 16, 24]],
    ['diagonal up-left', [6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3], [6, 12, 18, 24]],
  ])('detects a %s win for seat 0', (_name, moves, line) => {
    const state = playAll(moves);
    expect(state.winner).toBe(0);
    expect([...(state.winningLine ?? [])].sort((a, b) => a - b)).toEqual(line);
    expect(rules.status(state)).toMatchObject({
      phase: 'finished',
      result: { outcome: 'decisive', reasonKey: RESULT_KEYS.fourInARow },
    });
    expect(rules.activeSeats(state)).toEqual([]);
  });

  it('detects a win by seat 1 and ranks it first', () => {
    const state = playAll([0, 1, 0, 1, 0, 1, 2, 1]);
    expect(state.winner).toBe(1);
    const status = rules.status(state);
    expect(status.phase === 'finished' ? status.result.placements : []).toEqual([
      { seat: 0, rank: 2 },
      { seat: 1, rank: 1 },
    ]);
  });

  it('declares a draw when the board fills without four in a row', () => {
    // Column order that fills the board with no line of four (a known draw pattern).
    const pattern = [
      0, 1, 0, 1, 0, 1, 2, 3, 2, 3, 2, 3, 4, 5, 4, 5, 4, 5, 6, 6, 6, 6, 6, 6, 1, 0, 1, 0, 1, 0, 3, 2, 3, 2, 3,
      2, 5, 4, 5, 4, 5, 4,
    ];
    const state = playAll(pattern);
    expect(state.moves).toHaveLength(ROWS * COLUMNS);
    expect(state.winner).toBeNull();
    expect(state.draw).toBe(true);
    expect(rules.status(state)).toMatchObject({
      phase: 'finished',
      result: { outcome: 'draw', reasonKey: RESULT_KEYS.boardFull },
    });
  });

  it('rejects full columns, invalid columns, the wrong player and moves after the end', () => {
    const full = playAll([0, 0, 0, 0, 0, 0]);
    expect(rules.validate(full, { type: 'drop', column: 0 }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.columnFull,
    });
    expect(rules.validate(full, { type: 'drop', column: 9 }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.invalidColumn,
    });
    expect(rules.validate(full, { type: 'drop', column: 1 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
    const won = playAll([0, 0, 1, 1, 2, 2, 3]);
    expect(rules.validate(won, { type: 'drop', column: 5 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.finished,
    });
    expect(rules.legalActions?.(full, 0).map((action) => action.column)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('connect-four serializer', () => {
  it('round-trips through the move list', () => {
    const state = playAll([3, 2, 3, 2, 4]);
    const json = serializer.serialize(state);
    expect(json).toEqual({ v: 1, moves: [3, 2, 3, 2, 4] });
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
  });

  it('rejects impossible or malformed states', () => {
    expect(() => serializer.deserialize({ v: 1, moves: [0, 0, 0, 0, 0, 0, 0] }, 1)).toThrow(
      SerializationError,
    );
    expect(() => serializer.deserialize({ v: 1, moves: [0, 0, 1, 1, 2, 2, 3, 4] }, 1)).toThrow(
      SerializationError,
    );
    expect(() => serializer.deserialize({ v: 1, moves: [7] }, 1)).toThrow(SerializationError);
    expect(() => serializer.deserialize({ v: 2, moves: [] }, 1)).toThrow(SerializationError);
    expect(() => serializer.deserialize({ v: 1, moves: [] }, 2)).toThrow(SerializationError);
  });
});

describe('connect-four through the SDK', () => {
  it('passes the conformance kit', () => {
    const report = runConformance(definition, {
      playouts: 40,
      invalidActions: [
        { type: 'drop', column: 7 },
        { type: 'drop', column: -1 },
        { type: 'drop', column: 1.5 },
        { type: 'drop' },
        { type: 'drop', column: 3, extra: true },
      ],
    });
    expect(report.failures).toEqual([]);
    expect(report.plies).toBeGreaterThan(40 * 7);
  });

  it('matches the golden log: same moves, same final state hash', () => {
    const session = createSession({
      id: 'golden-1',
      definition,
      config: {},
      players: PLAYERS,
      seed: SEED,
      now: 0,
    });
    const moves = [3, 3, 4, 2, 5, 6, 2, 4, 1];
    moves.forEach((column, index) => {
      const outcome = session.submit(
        {
          sessionId: 'golden-1',
          actionId: `golden-${index}-move`,
          baseSeq: index,
          action: { type: 'drop', column },
        },
        index % 2,
        index,
      );
      expect(outcome.status).toBe('accepted');
    });
    expect(session.status).toBe('active');
    expect(session.stateHash()).toBe(stateHash({ v: 1, moves }));
    const replay = replayActions(definition, {
      sessionId: 'golden-1',
      config: {},
      players: PLAYERS,
      startedAt: 0,
      actions: session.actionLog,
    });
    expect(replay.finalStateHash).toBe(session.stateHash());
  });
});

describe('connect-four strings', () => {
  it('has the same keys in Persian and English', () => {
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });

  it('has a message for every error code and result key', () => {
    for (const key of [...Object.values(ERROR_CODES), ...Object.values(RESULT_KEYS)]) {
      expect(en).toHaveProperty([key]);
    }
  });
});
