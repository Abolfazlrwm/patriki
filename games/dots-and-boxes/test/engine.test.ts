import { SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  boxLines,
  boxesOf,
  config,
  definition,
  ERROR_CODES,
  initialState,
  lineCount,
  play,
  rules,
  serializer,
  type DotsAndBoxesState,
} from '../src/index.js';

const start = (rows = 2, columns = 2): DotsAndBoxesState => {
  const state = initialState({ rows, columns });
  if (!state) throw new Error('setup');
  return state;
};
const draw = (state: DotsAndBoxesState, lines: readonly number[]) =>
  lines.reduce((current, line) => play(current, { type: 'line', line }).state, state);

describe('dots-and-boxes rules', () => {
  it('numbers lines consistently with their boxes', () => {
    expect(lineCount(2, 2)).toBe(12);
    expect(boxLines(2, 2, 0)).toEqual([0, 2, 6, 7]);
    expect(boxLines(2, 2, 3)).toEqual([3, 5, 10, 11]);
    expect(boxesOf(2, 2, 2)).toEqual([0, 2]);
    expect(boxesOf(2, 2, 7)).toEqual([0, 1]);
  });

  it('claims a completed box and gives the same player another line', () => {
    const state = draw(start(), [0, 2, 6]);
    expect(state.turn).toBe(1);
    const next = play(state, { type: 'line', line: 7 });
    expect(next.state.boxes[0]).toBe(1);
    expect(next.state.turn).toBe(1);
    expect(next.events[0]).toMatchObject({ data: { claimed: [0] } });
  });

  it('claims two boxes with one line', () => {
    const state = draw(start(), [0, 1, 4, 6, 8]);
    // Line 7 now completes box 0 (0,2?,6,7) only when 2 is drawn; draw 2 first then check a double.
    const withMiddle = draw(state, [2, 3]);
    const double = play(withMiddle, { type: 'line', line: 7 });
    expect(double.events[0]?.data.claimed.length).toBe(2);
  });

  it('ends when all lines are drawn and compares boxes', () => {
    let state = start();
    for (let line = 0; line < lineCount(2, 2); line += 1) state = play(state, { type: 'line', line }).state;
    expect(rules.status(state).phase).toBe('finished');
    expect(state.boxes.every((owner) => owner >= 0)).toBe(true);
  });

  it('rejects drawn lines, missing lines and the wrong player', () => {
    const state = draw(start(), [0]);
    expect(rules.validate(state, { type: 'line', line: 0 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.taken,
    });
    expect(rules.validate(state, { type: 'line', line: 40 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.noLine,
    });
    expect(rules.validate(state, { type: 'line', line: 1 }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
  });

  it('round-trips, rejects bad logs and passes conformance for every preset', () => {
    const state = draw(start(), [0, 2, 6, 7]);
    const json = serializer.serialize(state);
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
    expect(() =>
      serializer.deserialize(
        {
          v: 1,
          setup: { rows: 2, columns: 2 },
          origin: null,
          log: [{ s: 0, a: { type: 'line', line: 12 } }],
        },
        1,
      ),
    ).toThrow(SerializationError);
    expect(initialState({ rows: 9, columns: 2 })).toBeNull();
    for (const preset of Object.values(config.presets ?? {})) {
      expect(
        runConformance(definition, {
          playouts: 4,
          config: { ...config.defaults, ...preset },
          invalidActions: [{ type: 'line', line: 84 }],
        }).failures,
      ).toEqual([]);
    }
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
