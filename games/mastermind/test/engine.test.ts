import { createSession, rngOrigin, SerializationError, type GamePlayer } from '@patriki/game-sdk';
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
  score,
  serializer,
  viewOf,
  type MastermindState,
} from '../src/index.js';

const ctx = { now: 0 };
const classic = { colors: 6, pegs: 4, maxGuesses: 10 };
const start = (players: 1 | 2, seed = '6e'.repeat(32)): MastermindState => {
  const state = initialState({ players, ...classic }, rngOrigin(seed));
  if (!state) throw new Error('setup');
  return state;
};
const two: GamePlayer[] = [
  { seat: 0, ref: 'a', kind: 'human', displayName: 'A' },
  { seat: 1, ref: 'b', kind: 'human', displayName: 'B' },
];

describe('mastermind rules', () => {
  it('scores black and white pegs correctly, including repeats', () => {
    expect(score([0, 1, 2, 3], [0, 1, 2, 3])).toEqual({ black: 4, white: 0 });
    expect(score([0, 1, 2, 3], [3, 2, 1, 0])).toEqual({ black: 0, white: 4 });
    expect(score([0, 0, 1, 1], [0, 1, 0, 2])).toEqual({ black: 1, white: 2 });
    expect(score([1, 1, 1, 1], [1, 2, 2, 2])).toEqual({ black: 1, white: 0 });
    expect(score([0, 1, 1, 2], [1, 1, 3, 3])).toEqual({ black: 1, white: 1 });
  });

  it('solo: the code comes from the seed; cracking it wins, running out loses', () => {
    const state = start(1);
    expect(state.phase).toBe('guessing');
    expect(viewOf(state, { kind: 'seat', seat: 0 }).secret).toBeNull();
    const solved = play(state, { type: 'guess', code: state.secret ?? [] }, 0).state;
    expect(rules.status(solved)).toMatchObject({
      phase: 'finished',
      result: { reasonKey: 'mastermind.result.cracked', stats: { won: true } },
    });
    let failing = state;
    const wrong = (state.secret ?? []).map((peg) => (peg + 1) % 6);
    for (let i = 0; i < 10; i += 1) failing = play(failing, { type: 'guess', code: wrong }, 0).state;
    expect(failing.phase).toBe('over');
    expect(rules.status(failing)).toMatchObject({
      result: { reasonKey: 'mastermind.result.kept', stats: { won: false } },
    });
    expect(rules.validate(failing, { type: 'guess', code: wrong }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.finished,
    });
  });

  it('two players: the maker sets a hidden code, the breaker guesses; turns and codes are validated', () => {
    const state = start(2);
    expect(rules.activeSeats(state)).toEqual([0]);
    expect(rules.validate(state, { type: 'guess', code: [0, 0, 0, 0] }, 1, ctx)).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
    expect(rules.validate(state, { type: 'set', code: [0, 0, 9, 0] }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.badCode,
    });
    expect(rules.validate(state, { type: 'set', code: [0, 0, 0] }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.badCode,
    });
    const set = play(state, { type: 'set', code: [5, 4, 3, 2] }, 0).state;
    expect(viewOf(set, { kind: 'seat', seat: 1 }).secret).toBeNull();
    expect(viewOf(set, { kind: 'seat', seat: 0 }).secret).toEqual([5, 4, 3, 2]);
    expect(viewOf(set, { kind: 'spectator' }).secret).toBeNull();
    const guessed = play(set, { type: 'guess', code: [5, 4, 2, 3] }, 1).state;
    expect(guessed.guesses[0]).toMatchObject({ black: 2, white: 2 });
    const done = play(guessed, { type: 'guess', code: [5, 4, 3, 2] }, 1).state;
    expect(rules.status(done)).toMatchObject({
      result: {
        placements: [
          { seat: 0, rank: 2 },
          { seat: 1, rank: 1 },
        ],
      },
    });
    const session = createSession({
      id: 's',
      definition,
      config: classic,
      players: two,
      seed: '6e'.repeat(32),
      now: 0,
    });
    session.submit(
      { sessionId: 's', actionId: 'a1', baseSeq: 0, action: { type: 'set', code: [1, 2, 3, 4] } },
      0,
      0,
    );
    expect(JSON.stringify(session.viewFor({ kind: 'seat', seat: 1 }))).not.toContain('[1,2,3,4]');
  });

  it('round-trips through the serializer and passes conformance for one and two players', () => {
    const state = play(start(1), { type: 'guess', code: [0, 1, 2, 3] }, 0).state;
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).guesses).toEqual(state.guesses);
    expect(() =>
      serializer.deserialize({ ...(json as object), setup: { players: 3, ...classic } }, 1),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, { playouts: 2, invalidActions: [{ type: 'guess', code: [0, 0, 0, 9] }] })
        .failures,
    ).toEqual([]);
    expect(runConformance(definition, { playouts: 2, players: two }).failures).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
