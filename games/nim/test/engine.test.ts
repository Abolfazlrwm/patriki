import { createSession, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  config,
  definition,
  ERROR_CODES,
  initialState,
  play,
  rules,
  serializer,
  type NimState,
} from '../src/index.js';

const start = (piles: number[] = [3, 4, 5]): NimState => {
  const state = initialState(piles);
  if (!state) throw new Error('setup');
  return state;
};

describe('nim rules', () => {
  it('removes objects from one pile and alternates turns', () => {
    const next = play(start(), { type: 'take', pile: 1, count: 3 }).state;
    expect(next.piles).toEqual([3, 1, 5]);
    expect(next.turn).toBe(1);
  });

  it('awards the game to the player who takes the last object', () => {
    let state = start([1, 2]);
    state = play(state, { type: 'take', pile: 1, count: 2 }).state;
    state = play(state, { type: 'take', pile: 0, count: 1 }).state;
    expect(state.winner).toBe(1);
    expect(rules.status(state)).toMatchObject({
      phase: 'finished',
      result: {
        placements: [
          { seat: 0, rank: 2 },
          { seat: 1, rank: 1 },
        ],
      },
    });
  });

  it('rejects empty or missing piles, too many objects and the wrong player', () => {
    const state = play(start(), { type: 'take', pile: 0, count: 3 }).state;
    expect(rules.validate(state, { type: 'take', pile: 0, count: 1 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.noPile,
    });
    expect(rules.validate(state, { type: 'take', pile: 4, count: 1 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.noPile,
    });
    expect(rules.validate(state, { type: 'take', pile: 1, count: 5 }, 1, { now: 0 })).toMatchObject({
      code: ERROR_CODES.tooMany,
    });
    expect(rules.validate(state, { type: 'take', pile: 1, count: 1 }, 0, { now: 0 })).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
  });

  it('validates configuration presets and rejects bad setups', () => {
    for (const preset of Object.values(config.presets ?? {})) {
      const session = createSession({
        id: 's',
        definition,
        config: { ...config.defaults, ...preset },
        players: [
          { seat: 0, ref: 'a', kind: 'human', displayName: 'A' },
          { seat: 1, ref: 'b', kind: 'human', displayName: 'B' },
        ],
        seed: '0'.repeat(64),
        now: 0,
      });
      expect(session.state.piles.length).toBeGreaterThan(0);
    }
    expect(initialState([0])).toBeNull();
    expect(initialState('x')).toBeNull();
  });

  it('round-trips through the serializer, rejects bad logs and passes conformance', () => {
    const state = play(start(), { type: 'take', pile: 2, count: 4 }).state;
    const json = serializer.serialize(state);
    expect(serializer.serialize(serializer.deserialize(json, 1))).toEqual(json);
    expect(() =>
      serializer.deserialize(
        { v: 1, setup: [3], origin: null, log: [{ s: 0, a: { type: 'take', pile: 0, count: 4 } }] },
        1,
      ),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, {
        playouts: 20,
        invalidActions: [
          { type: 'take', pile: 0, count: 0 },
          { type: 'take', pile: 9, count: 1 },
        ],
      }).failures,
    ).toEqual([]);
    expect(runConformance(definition, { playouts: 5, config: { piles: [1, 3, 5, 7] } }).failures).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
