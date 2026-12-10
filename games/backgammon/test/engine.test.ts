import { rngOrigin, SerializationError } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  legalSteps,
  MOVE_LIMIT,
  pipCount,
  play,
  pointsWon,
  rules,
  serializer,
  viewOf,
  type BackgammonState,
  type Seat,
} from '../src/index.js';

const SEED = '5a'.repeat(32);
const ctx = { now: 0 };
const start = (seed = SEED): BackgammonState => {
  const state = initialState(null, rngOrigin(seed));
  if (!state) throw new Error('setup');
  return state;
};

/** A custom position: `light`/`dark` map point index → checker count. */
function position(
  light: Record<number, number>,
  dark: Record<number, number>,
  options: { turn?: Seat; dice?: number[]; bar?: [number, number]; off?: [number, number] } = {},
): BackgammonState {
  const points = Array.from({ length: 24 }, () => 0);
  for (const [index, count] of Object.entries(light)) points[Number(index)] = count;
  for (const [index, count] of Object.entries(dark)) points[Number(index)] = -count;
  const dice = options.dice ?? [6, 1];
  return {
    ...start(),
    points,
    bar: options.bar ?? [0, 0],
    off: options.off ?? [0, 0],
    turn: options.turn ?? 0,
    dice,
    rolled: [dice[0] ?? 1, dice[1] ?? dice[0] ?? 1],
  };
}
const move = (state: BackgammonState, from: number | 'bar', die: number) =>
  play(state, { type: 'move', from, die }, state.turn);
const check = (state: BackgammonState, from: number | 'bar', die: number, seat: number = state.turn) =>
  rules.validate(state, { type: 'move', from, die }, seat, ctx);

describe('backgammon rules', () => {
  it('starts from the standard position with a decided opening roll', () => {
    const state = start();
    expect(state.points.filter((value) => value > 0).reduce((a, b) => a + b, 0)).toBe(15);
    expect(state.points.filter((value) => value < 0).reduce((a, b) => a - b, 0)).toBe(15);
    expect(pipCount(state, 0)).toBe(167);
    expect(pipCount(state, 1)).toBe(167);
    expect(state.rolled[0]).not.toBe(state.rolled[1]);
    expect(state.turn).toBe(state.rolled[0] > state.rolled[1] ? 0 : 1);
    expect(start()).toEqual(state);
    expect(initialState(null, null)).toBeNull();
    expect(check(state, 0, state.dice[0] ?? 1, state.turn === 0 ? 1 : 0)).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
  });

  it('hits blots, refuses blocked points and unavailable dice', () => {
    const state = position({ 10: 2, 0: 13 }, { 4: 1, 9: 2, 23: 12 }, { dice: [6, 1] });
    expect(check(state, 10, 1)).toMatchObject({ code: ERROR_CODES.illegal });
    expect(check(state, 10, 5)).toMatchObject({ code: ERROR_CODES.noDie });
    const hit = move(state, 10, 6);
    expect(hit.events[0]).toMatchObject({ type: 'checker.moved', data: { from: 10, to: 4, hit: true } });
    expect(hit.state.bar).toEqual([0, 1]);
    expect(hit.state.points[4]).toBe(1);
    expect(hit.state.dice).toEqual([1]);
    expect(hit.state.turn).toBe(0);
  });

  it('forces checkers on the bar to enter first, into the opponent home board', () => {
    const state = position({ 5: 14 }, { 20: 2, 0: 13 }, { dice: [3, 4], bar: [1, 0] });
    expect(check(state, 5, 3)).toMatchObject({ code: ERROR_CODES.mustEnter });
    expect(check(state, 'bar', 4)).toMatchObject({ code: ERROR_CODES.illegal });
    const entered = move(state, 'bar', 3);
    expect(entered.events[0]).toMatchObject({ data: { from: 'bar', to: 21 } });
    expect(entered.state.bar).toEqual([0, 0]);
  });

  it('requires using both dice when possible, otherwise the larger die', () => {
    const both = position({ 20: 1, 3: 1, 0: 13 }, { 13: 2, 23: 13 }, { dice: [6, 1] });
    expect(
      legalSteps(both)
        .map((step) => `${step.from}/${step.die}`)
        .sort(),
    ).toEqual(['20/6', '3/1']);
    expect(check(both, 20, 1)).toMatchObject({ code: ERROR_CODES.mustUseDice });
    const larger = position({ 20: 1, 0: 14 }, { 13: 2, 23: 13 }, { dice: [6, 1] });
    expect(legalSteps(larger).map((step) => `${step.from}/${step.die}`)).toEqual(['20/6']);
    expect(check(larger, 20, 1)).toMatchObject({ code: ERROR_CODES.mustUseDice });
  });

  it('plays doubles four times', () => {
    let state = position({ 23: 2, 12: 5, 7: 3, 5: 5 }, { 0: 2, 11: 5, 16: 3, 18: 5 }, { dice: [3, 3, 3, 3] });
    for (let index = 0; index < 3; index += 1) {
      state = move(state, 12, 3).state;
      expect(state.turn).toBe(0);
    }
    expect(state.dice).toEqual([3]);
    const last = move(state, 12, 3);
    expect(last.state.turn).toBe(1);
    expect(last.events.some((event) => event.type === 'dice.rolled' && event.data.seat === 1)).toBe(true);
  });

  it('bears off with exact and higher dice only when every checker is home', () => {
    const notHome = position({ 6: 1, 2: 14 }, { 23: 15 }, { dice: [3, 1] });
    expect(check(notHome, 2, 3)).toMatchObject({ code: ERROR_CODES.illegal });
    const home = position({ 4: 1, 2: 3, 0: 11 }, { 23: 15 }, { dice: [6, 3] });
    expect(check(home, 2, 6)).toMatchObject({ code: ERROR_CODES.illegal });
    expect(check(home, 4, 6)).toEqual({ ok: true });
    expect(check(home, 2, 3)).toEqual({ ok: true });
    const off = move(home, 4, 6);
    expect(off.events[0]).toMatchObject({ data: { to: 'off' } });
    expect(off.state.off).toEqual([1, 0]);
    expect(check(off.state, 2, 3)).toEqual({ ok: true });
  });

  it('skips a player who cannot enter against a closed board', () => {
    const state = position(
      { 0: 14 },
      { 18: 2, 19: 2, 20: 2, 21: 2, 22: 2, 23: 2, 10: 3 },
      { turn: 1, dice: [1], bar: [1, 0] },
    );
    const result = move(state, 10, 1);
    expect(result.events.some((event) => event.type === 'turn.skipped' && event.data.seat === 0)).toBe(true);
    expect(result.state.turn).toBe(1);
    expect(legalSteps(result.state).length).toBeGreaterThan(0);
  });

  it('scores single, gammon and backgammon wins', () => {
    const finish = (dark: Record<number, number>, darkOff: number, darkBar = 0) => {
      const state = position({ 0: 1 }, dark, { dice: [1, 2], off: [14, darkOff], bar: [0, darkBar] });
      const done = move(state, 0, 2).state;
      expect(done.winner).toBe(0);
      expect(rules.activeSeats(done)).toEqual([]);
      return done;
    };
    expect(pointsWon(finish({ 23: 14 }, 1))).toBe(1);
    expect(pointsWon(finish({ 23: 15 }, 0))).toBe(2);
    expect(pointsWon(finish({ 23: 14, 3: 1 }, 0))).toBe(3);
    expect(pointsWon(finish({ 23: 14 }, 0, 1))).toBe(3);
    expect(rules.status(finish({ 23: 15 }, 0))).toMatchObject({
      phase: 'finished',
      result: { reasonKey: 'backgammon.result.gammon', stats: { points: 2 } },
    });
    expect(check(finish({ 23: 15 }, 0), 0, 1, 1)).toMatchObject({ code: ERROR_CODES.finished });
  });

  it('ends at the move limit: the lower pip count wins, equal counts draw (regression: endless hitting)', () => {
    const atLimit = (light: Record<number, number>, dark: Record<number, number>) => {
      const base = position(light, dark, { dice: [6, 1] });
      const filler = Array.from({ length: MOVE_LIMIT - 1 }, () => ({
        seat: 0,
        action: { type: 'move' as const, from: 0, die: 1 },
      }));
      return move({ ...base, log: filler }, 20, 6).state;
    };
    // Light finishes the limit move 20 → 14: 15 + 14 × 1 = 29 pips.
    const ahead = atLimit({ 20: 1, 0: 14 }, { 12: 15 });
    expect(pipCount(ahead, 0)).toBe(29);
    expect(pipCount(ahead, 1)).toBe(180);
    expect(ahead.limitReached).toBe(true);
    expect(rules.activeSeats(ahead)).toEqual([]);
    expect(rules.status(ahead)).toMatchObject({
      phase: 'finished',
      result: {
        reasonKey: 'backgammon.result.limit',
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
    expect(check(ahead, 0, 1)).toMatchObject({ code: ERROR_CODES.finished });
    // Dark: 14 × 1 + 1 × 15 = 29 pips, equal to light.
    const tie = atLimit({ 20: 1, 0: 14 }, { 23: 14, 9: 1 });
    expect(pipCount(tie, 1)).toBe(29);
    expect(rules.status(tie)).toMatchObject({
      phase: 'finished',
      result: { reasonKey: 'backgammon.result.limit-draw', outcome: 'draw' },
    });
  });

  it('never reveals the dice generator, replays deterministically and passes conformance', () => {
    let state = start();
    for (let step = 0; step < 40 && state.winner === null; step += 1) {
      const action = rules.legalActions?.(state, state.turn)?.[0];
      if (!action) break;
      state = play(state, action, state.turn).state;
    }
    const view = viewOf(state, { kind: 'seat', seat: 0 });
    expect(JSON.stringify(view)).not.toContain('rng');
    const json = serializer.serialize(state);
    const restored = serializer.deserialize(json, 1);
    expect(restored.points).toEqual(state.points);
    expect(restored.dice).toEqual(state.dice);
    expect(serializer.serialize(restored)).toEqual(json);
    expect(() =>
      serializer.deserialize(
        { ...(json as object), log: [{ s: 0, a: { type: 'move', from: 3, die: 6 } }] },
        1,
      ),
    ).toThrow(SerializationError);
    expect(
      runConformance(definition, { playouts: 3, invalidActions: [{ type: 'move', from: 24, die: 1 }] })
        .failures,
    ).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });
});
