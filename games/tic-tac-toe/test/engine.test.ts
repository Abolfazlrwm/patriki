import { createSession, SerializationError } from '@patriki/game-sdk';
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
  type TicTacToeState,
} from '../src/index.js';

const PLAYERS = [
  { seat: 0, ref: 'a', kind: 'human', displayName: 'A' },
  { seat: 1, ref: 'b', kind: 'human', displayName: 'B' },
] as const;

function playAll(cells: readonly number[]): TicTacToeState {
  let state = initialState();
  if (!state) throw new Error('setup');
  for (const cell of cells) state = play(state, { type: 'mark', cell }).state;
  return state;
}

describe('tic-tac-toe rules', () => {
  it.each([
    ['row', [0, 3, 1, 4, 2], [0, 1, 2]],
    ['column', [0, 1, 3, 2, 6], [0, 3, 6]],
    ['diagonal', [0, 1, 4, 2, 8], [0, 4, 8]],
    ['anti-diagonal', [2, 0, 4, 1, 6], [2, 4, 6]],
  ])('detects a %s win', (_name, moves, line) => {
    const state = playAll(moves);
    expect(state.winner).toBe(0);
    expect(state.line).toEqual(line);
    expect(rules.status(state)).toMatchObject({ phase: 'finished', result: { outcome: 'decisive' } });
    expect(rules.activeSeats(state)).toEqual([]);
  });

  it('lets O win and declares a full board without a line a draw', () => {
    expect(playAll([0, 4, 1, 2, 8, 6]).winner).toBe(1);
    const draw = playAll([0, 1, 2, 4, 3, 5, 7, 6, 8]);
    expect(draw.draw).toBe(true);
    expect(rules.status(draw)).toMatchObject({ phase: 'finished', result: { outcome: 'draw' } });
  });

  it('rejects occupied squares, the wrong player and moves after the end', () => {
    const state = playAll([4]);
    expect(rules.validate(state, { type: 'mark', cell: 4 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.occupied,
    });
    expect(rules.validate(state, { type: 'mark', cell: 0 }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
    const won = playAll([0, 3, 1, 4, 2]);
    expect(rules.validate(won, { type: 'mark', cell: 8 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.finished,
    });
  });

  it('round-trips through the serializer and refuses impossible logs', () => {
    const state = playAll([4, 0, 8]);
    const json = serializer.serialize(state);
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
    expect(() =>
      serializer.deserialize(
        {
          v: 1,
          setup: null,
          origin: null,
          log: [
            { s: 0, a: { type: 'mark', cell: 4 } },
            { s: 1, a: { type: 'mark', cell: 4 } },
          ],
        },
        1,
      ),
    ).toThrow(SerializationError);
  });

  it('passes the SDK conformance kit and supports resignation', () => {
    const report = runConformance(definition, {
      playouts: 30,
      invalidActions: [{ type: 'mark', cell: 9 }, { type: 'mark', cell: -1 }, { type: 'mark' }],
    });
    expect(report.failures).toEqual([]);
    const session = createSession({
      id: 's',
      definition,
      config: {},
      players: PLAYERS,
      seed: '0'.repeat(64),
      now: 0,
    });
    session.submit(
      { sessionId: 's', actionId: 'resign-01', baseSeq: 0, action: { type: 'core.resign' } },
      0,
      0,
    );
    expect(session.result?.placements).toEqual([
      { seat: 0, rank: 2 },
      { seat: 1, rank: 1 },
    ]);
  });

  it('has the same translation keys in Persian and English', () => {
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
