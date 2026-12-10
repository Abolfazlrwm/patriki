import { rngOrigin, type Difficulty } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  botDirection,
  definition,
  EMPTY,
  ERROR_CODES,
  initialState,
  PAUSE_TICKS,
  play,
  rules,
  serializer,
  step,
  WIDTH,
  type TronState,
} from '../src/index.js';

const ctx = { now: 0 };
const seed = (n: number) => n.toString(16).padStart(64, '0');
const start = (bots: (Difficulty | null)[] = [null, null], rounds = 3, n = 1): TronState => {
  const state = initialState({ rounds, bots }, rngOrigin(seed(n)));
  if (!state) throw new Error('setup');
  return state;
};
const tick = (state: TronState, turns: { cycle: number; dir: 'up' | 'down' | 'left' | 'right' }[] = []) =>
  play(state, { type: 'tick', turns }, 0).state;
const skipPause = (state: TronState) => {
  let current = state;
  while (current.pause > 0) current = tick(current);
  return current;
};

describe('light cycles rules', () => {
  it('starts with a pause, then both cycles move and leave trails', () => {
    let state = start();
    expect(state.pause).toBe(PAUSE_TICKS);
    state = skipPause(state);
    const heads = state.cycles.map((cycle) => cycle.head);
    state = tick(state);
    expect(state.cycles[0]?.head).toBe((heads[0] ?? 0) + 1);
    expect(state.cycles[1]?.head).toBe((heads[1] ?? 0) - 1);
    expect(state.grid[heads[0] ?? 0]).toBe(0);
    expect(rules.validate(state, { type: 'tick', turns: [{ cycle: 0, dir: 'left' }] }, 0, ctx)).toMatchObject(
      { code: ERROR_CODES.reverse },
    );
  });

  it('a crash wins the round for the other player and starts a fresh round', () => {
    let state = skipPause(start());
    // Cycle 0 turns up and runs into the top wall after 16 ticks; cycle 1 keeps going left.
    state = tick(state, [{ cycle: 0, dir: 'up' }]);
    let events: unknown[] = [];
    for (let i = 0; i < 40 && state.round === 1; i += 1) {
      const next = play(state, { type: 'tick', turns: [] }, 0);
      events = next.events;
      state = next.state;
    }
    expect(state.wins).toEqual([0, 1]);
    expect(events).toContainEqual({ type: 'round.won', data: { cycle: 1 } });
    expect(state.round).toBe(2);
    expect(state.pause).toBe(PAUSE_TICKS);
    expect(state.grid.filter((cell) => cell !== EMPTY)).toHaveLength(2);
  });

  it('head-on meetings are drawn rounds; the match ends at the majority', () => {
    const base = skipPause(start([null, null], 1));
    const grid = Array.from({ length: base.grid.length }, () => EMPTY);
    grid[5] = 0;
    grid[7] = 1;
    const meeting: TronState = {
      ...base,
      grid,
      cycles: [
        { head: 5, dir: 'right', alive: true, bot: null },
        { head: 7, dir: 'left', alive: true, bot: null },
      ],
    };
    const drawn = tick(meeting);
    expect(drawn.lastRound).toBe('draw');
    expect(drawn.wins).toEqual([0, 0]);
    expect(drawn.over).toBe(false);
    const edge: TronState = {
      ...meeting,
      cycles: [
        { head: WIDTH - 1, dir: 'right', alive: true, bot: null },
        { head: 7 + WIDTH * 3, dir: 'left', alive: true, bot: null },
      ],
    };
    const done = tick(edge);
    expect(done.over).toBe(true);
    expect(rules.status(done)).toMatchObject({
      phase: 'finished',
      result: {
        reasonKey: 'tron.result.match',
        placements: [
          { seat: 0, rank: 2 },
          { seat: 1, rank: 1 },
        ],
      },
    });
    expect(rules.validate(done, { type: 'tick', turns: [] }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.finished,
    });
  });

  it('only steers your own cycle unless both players share the device', () => {
    expect(start([null, null]).shared).toBe(true);
    const versus = start([null, 'hard']);
    expect(rules.activeSeats(versus)).toEqual([0]);
    expect(rules.validate(versus, { type: 'tick', turns: [{ cycle: 1, dir: 'up' }] }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.notYours,
    });
  });

  it('stronger computer drivers survive longer than easy ones', () => {
    // Drive cycle 1 alone (cycle 0 stays parked) and count how long it survives.
    const survival = (level: Difficulty, n: number) => {
      const base = skipPause(start([null, level], 1, n));
      const grid = [...base.grid];
      let me = { head: base.cycles[1]?.head ?? 0, dir: base.cycles[1]?.dir ?? ('left' as const) };
      let roll = n * 7919;
      let ticks = 0;
      for (; ticks < 1500; ticks += 1) {
        roll = (roll * 1103515245 + 12345) % 2147483648;
        const state: TronState = {
          ...base,
          grid,
          cycles: [
            base.cycles[0] ?? { head: 0, dir: 'right', alive: true, bot: null },
            { ...me, alive: true, bot: level },
          ],
        };
        const dir = botDirection(state, 1, (roll % 1000) / 1000);
        const next = step(me.head, dir);
        if (next === null || grid[next] !== EMPTY) break;
        grid[next] = 1;
        me = { head: next, dir };
      }
      return ticks;
    };
    let easy = 0;
    let medium = 0;
    let hard = 0;
    for (const n of [1, 2, 3]) {
      easy += survival('easy', n);
      medium += survival('medium', n);
      hard += survival('hard', n);
    }
    expect(medium).toBeGreaterThan(easy);
    expect(hard).toBeGreaterThan(easy);
  }, 120_000);

  it('round-trips through the serializer and passes conformance', () => {
    let state = start([null, 'medium']);
    for (let i = 0; i < 20; i += 1) state = tick(state);
    expect(serializer.deserialize(serializer.serialize(state), 1).grid).toEqual(state.grid);
    expect(runConformance(definition, { playouts: 2, maxPlies: 3000 }).failures).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  }, 120_000);
});
