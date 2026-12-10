import { createSession, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  MAX_MISSES,
  parseWord,
  play,
  rules,
  serializer,
  viewOf,
  ZWNJ,
  type HangmanState,
} from '../src/index.js';

const start = (word: string): HangmanState => {
  const state = initialState();
  if (!state) throw new Error('setup');
  return play(state, { type: 'set-word', word }, 0).state;
};
const guess = (state: HangmanState, letters: string) =>
  [...letters].reduce((current, letter) => play(current, { type: 'guess', letter }, 1).state, state);

describe('hangman rules', () => {
  it('validates words: one alphabet, 3–16 letters, Persian normalization and ZWNJ', () => {
    expect(parseWord('Hello')?.script).toBe('latin');
    expect(parseWord('كتاب')?.letters.join('')).toBe('کتاب');
    expect(parseWord(`می${ZWNJ}روم`)?.script).toBe('persian');
    for (const bad of ['hi', 'two words', 'abc1', 'helloسلام', `${ZWNJ}abc`, 'a'.repeat(17)])
      expect(parseWord(bad)).toBeNull();
  });

  it('never shows the secret to the guesser or spectators before the end', () => {
    const state = start('secret');
    expect(viewOf(state, { kind: 'seat', seat: 0 }).pattern.join('')).toBe('secret');
    expect(JSON.stringify(viewOf(state, { kind: 'seat', seat: 1 }))).not.toContain('secret');
    expect(viewOf(state, { kind: 'spectator' }).pattern).toEqual([null, null, null, null, null, null]);
    expect(viewOf(guess(state, 'e'), { kind: 'seat', seat: 1 }).pattern).toEqual([
      null,
      'e',
      null,
      null,
      'e',
      null,
    ]);
  });

  it('lets the guesser win by revealing every letter', () => {
    const state = guess(start('aloha'), 'alho');
    expect(rules.status(state)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 2 },
          { seat: 1, rank: 1 },
        ],
      },
    });
    expect(viewOf(state, { kind: 'spectator' }).pattern.join('')).toBe('aloha');
  });

  it('lets the setter win after six wrong guesses and treats آ as ا', () => {
    const lost = guess(start('quiz'), 'abcdef');
    expect(lost.misses).toBe(MAX_MISSES);
    expect(rules.status(lost)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
    const persian = guess(start('آبان'), 'ا');
    expect(viewOf(persian, { kind: 'seat', seat: 1 }).pattern).toEqual(['آ', null, 'ا', null]);
  });

  it('rejects bad words, wrong alphabets, repeated letters and the wrong player', () => {
    const empty = initialState();
    if (!empty) throw new Error('setup');
    expect(rules.validate(empty, { type: 'set-word', word: 'x1' }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.badWord,
    });
    expect(rules.validate(empty, { type: 'guess', letter: 'a' }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
    const state = guess(start('house'), 'h');
    expect(rules.validate(state, { type: 'guess', letter: 'h' }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.repeated,
    });
    expect(rules.validate(state, { type: 'guess', letter: 'ب' }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.badLetter,
    });
    expect(rules.validate(state, { type: 'guess', letter: 'o' }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
  });

  it('round-trips through the serializer, rejects impossible logs and passes conformance', () => {
    const state = guess(start('planet'), 'pz');
    const json = serializer.serialize(state);
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
    expect(() =>
      serializer.deserialize(
        { v: 1, setup: null, origin: null, log: [{ s: 1, a: { type: 'guess', letter: 'a' } }] },
        1,
      ),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, {
        playouts: 10,
        invalidActions: [
          { type: 'guess', letter: '' },
          { type: 'set-word', word: '' },
        ],
      }).failures,
    ).toEqual([]);
    const session = createSession({
      id: 's',
      definition,
      config: {},
      players: [
        { seat: 0, ref: 'a', kind: 'human', displayName: 'A' },
        { seat: 1, ref: 'b', kind: 'human', displayName: 'B' },
      ],
      seed: '0'.repeat(64),
      now: 0,
    });
    expect(
      session.submit(
        { sessionId: 's', actionId: 'set-word-1', baseSeq: 0, action: { type: 'set-word', word: 'شیر' } },
        0,
        0,
      ).status,
    ).toBe('accepted');
    expect(JSON.stringify(session.viewFor({ kind: 'seat', seat: 1 }))).not.toContain('شیر');
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
