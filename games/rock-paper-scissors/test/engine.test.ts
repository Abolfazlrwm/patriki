import { createSession, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  MAX_ROUNDS,
  play,
  roundWinner,
  rules,
  serializer,
  viewOf,
  type Choice,
  type RockPaperScissorsState,
} from '../src/index.js';

const start = (bestOf = 3): RockPaperScissorsState => {
  const state = initialState(bestOf);
  if (!state) throw new Error('setup');
  return state;
};
const round = (state: RockPaperScissorsState, a: Choice, b: Choice) =>
  play(play(state, { type: 'choose', choice: a }, 0).state, { type: 'choose', choice: b }, 1);

describe('rock-paper-scissors rules', () => {
  it('knows which choice wins', () => {
    expect(roundWinner('rock', 'scissors')).toBe(0);
    expect(roundWinner('rock', 'paper')).toBe(1);
    expect(roundWinner('paper', 'paper')).toBeNull();
  });

  it('keeps a choice hidden from the opponent and spectators until both have chosen', () => {
    const half = play(start(), { type: 'choose', choice: 'paper' }, 0);
    expect(half.events).toEqual([{ type: 'choice.made', data: { seat: 0 } }]);
    expect(viewOf(half.state, { kind: 'seat', seat: 0 }).yourChoice).toBe('paper');
    expect(JSON.stringify(viewOf(half.state, { kind: 'seat', seat: 1 }))).not.toContain('paper');
    expect(JSON.stringify(viewOf(half.state, { kind: 'spectator' }))).not.toContain('paper');
    expect(rules.activeSeats(half.state)).toEqual([1]);
    expect(rules.validate(half.state, { type: 'choose', choice: 'rock' }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.alreadyChosen,
    });
  });

  it('reveals both choices together, replays ties and ends at the target score', () => {
    let state = start(3);
    const tie = round(state, 'rock', 'rock');
    expect(tie.state.score).toEqual([0, 0]);
    expect(tie.events.at(-1)).toMatchObject({
      type: 'round.revealed',
      data: { choices: ['rock', 'rock'], winner: null },
    });
    state = round(tie.state, 'rock', 'scissors').state;
    state = round(state, 'paper', 'rock').state;
    expect(rules.status(state)).toMatchObject({
      phase: 'finished',
      result: {
        outcome: 'decisive',
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
    expect(rules.activeSeats(state)).toEqual([]);
  });

  it('declares a draw after too many tied rounds', () => {
    let state = start(1);
    for (let index = 0; index < MAX_ROUNDS; index += 1) state = round(state, 'rock', 'rock').state;
    expect(rules.status(state)).toMatchObject({ phase: 'finished', result: { outcome: 'draw' } });
  });

  it('round-trips through the serializer and keeps pending choices out of views', () => {
    const state = play(
      round(start(), 'rock', 'paper').state,
      { type: 'choose', choice: 'scissors' },
      1,
    ).state;
    const json = serializer.serialize(state);
    const restored = serializer.deserialize(json, 1);
    expect(serializer.serialize(restored)).toEqual(json);
    expect(viewOf(restored, { kind: 'seat', seat: 0 }).yourChoice).toBeNull();
    expect(() =>
      serializer.deserialize(
        {
          v: 1,
          setup: 3,
          origin: null,
          log: [
            { s: 0, a: { type: 'choose', choice: 'rock' } },
            { s: 0, a: { type: 'choose', choice: 'rock' } },
          ],
        },
        1,
      ),
    ).toThrow(SerializationError);
  });

  it('accepts simultaneous submissions through the session and passes conformance', () => {
    const session = createSession({
      id: 's',
      definition,
      config: { bestOf: 1 },
      players: [
        { seat: 0, ref: 'a', kind: 'human', displayName: 'A' },
        { seat: 1, ref: 'b', kind: 'human', displayName: 'B' },
      ],
      seed: '0'.repeat(64),
      now: 0,
    });
    expect(session.activeSeats()).toEqual([0, 1]);
    expect(
      session.submit(
        { sessionId: 's', actionId: 'seat-one-1', baseSeq: 0, action: { type: 'choose', choice: 'paper' } },
        1,
        0,
      ).status,
    ).toBe('accepted');
    expect(
      session.submit(
        { sessionId: 's', actionId: 'seat-zero-1', baseSeq: 0, action: { type: 'choose', choice: 'rock' } },
        0,
        0,
      ).status,
    ).toBe('accepted');
    expect(session.result?.placements).toEqual([
      { seat: 0, rank: 2 },
      { seat: 1, rank: 1 },
    ]);
    expect(
      runConformance(definition, { playouts: 20, invalidActions: [{ type: 'choose', choice: 'lizard' }] })
        .failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
