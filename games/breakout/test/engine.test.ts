import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  AUTO_LAUNCH,
  BALL,
  brickRect,
  definition,
  ERROR_CODES,
  FIELD,
  initialState,
  PADDLE,
  play,
  rules,
  serializer,
  type BreakoutAction,
  type BreakoutState,
} from '../src/index.js';

const ctx = { now: 0 };
const start = (): BreakoutState => {
  const state = initialState({}, null);
  if (!state) throw new Error('setup');
  return state;
};
const tick = (state: BreakoutState, aim: number | null = null, launch = false) =>
  play(state, { type: 'tick', aim, launch }, 0).state;
/** A perfect player: always aims the paddle at the ball. */
const follow = (state: BreakoutState): BreakoutAction => ({
  type: 'tick',
  aim: Math.max(0, Math.min(FIELD.width, state.ball.x)),
  launch: state.serving,
});

describe('breakout rules', () => {
  it('serves from the paddle, follows it, and launches on request or automatically', () => {
    let state = start();
    expect(state.serving).toBe(true);
    state = tick(state, 0);
    expect(state.paddle).toBe(FIELD.width / 2 - PADDLE.speed);
    expect(state.ball.x).toBe(state.paddle);
    const launched = tick(state, null, true);
    expect(launched.serving).toBe(false);
    expect(launched.ball.vy).toBeLessThan(0);
    let waiting = start();
    for (let i = 0; i < AUTO_LAUNCH; i += 1) waiting = tick(waiting);
    expect(waiting.serving).toBe(false);
    expect(rules.validate(start(), { type: 'tick', aim: 999, launch: false }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.notYourTurn,
    });
  });

  it('breaks bricks for points and bounces off the walls and paddle', () => {
    const base = start();
    const target = brickRect(0);
    const state: BreakoutState = {
      ...base,
      serving: false,
      ball: { x: target.x + 10, y: target.y + target.height + BALL, vx: 0, vy: -4 },
    };
    let current = state;
    for (let i = 0; i < 5 && current.bricks.includes(0); i += 1) current = tick(current);
    expect(current.bricks).not.toContain(0);
    expect(current.score).toBeGreaterThan(0);
    expect(current.ball.vy).toBeGreaterThan(0);
    // Ball falling onto the paddle's right side bounces up and to the right.
    const paddleHit: BreakoutState = {
      ...base,
      serving: false,
      paddle: 200,
      ball: { x: 220, y: PADDLE.y - 4, vx: 0, vy: 4 },
    };
    const bounced = tick(paddleHit, 200);
    expect(bounced.ball.vy).toBeLessThan(0);
    expect(bounced.ball.vx).toBeGreaterThan(0);
  });

  it('loses a life when the ball drops and ends with no lives left', () => {
    const base = start();
    const falling: BreakoutState = {
      ...base,
      serving: false,
      lives: 1,
      paddle: 40,
      ball: { x: 350, y: FIELD.height, vx: 0, vy: 5 },
    };
    const result = play(falling, { type: 'tick', aim: null, launch: false }, 0);
    expect(result.events).toContainEqual({ type: 'ball.lost', data: { lives: 0 } });
    expect(result.state.over).toBe(true);
    expect(rules.status(result.state)).toMatchObject({
      phase: 'finished',
      result: { reasonKey: 'breakout.result.lost', stats: { won: false } },
    });
  });

  it('clearing the last brick of level 3 wins', () => {
    const base = start();
    const target = brickRect(0);
    const state: BreakoutState = {
      ...base,
      level: 3,
      bricks: [0],
      serving: false,
      ball: { x: target.x + 10, y: target.y + target.height + 2, vx: 0, vy: -4 },
    };
    const done = tick(state);
    expect(done.won).toBe(true);
    expect(rules.status(done)).toMatchObject({
      result: { reasonKey: 'breakout.result.won', stats: { won: true } },
    });
    const nextLevel = tick({ ...state, level: 1 });
    expect(nextLevel.level).toBe(2);
    expect(nextLevel.bricks.length).toBe(5 * 8);
  });

  it('a player who tracks the ball clears bricks and keeps lives far longer than one who does not', () => {
    let good = start();
    for (let i = 0; i < 3000 && !good.over; i += 1) good = play(good, follow(good), 0).state;
    let idle = start();
    for (let i = 0; i < 3000 && !idle.over; i += 1) idle = tick(idle, 0);
    expect(idle.over).toBe(true);
    expect(good.score).toBeGreaterThan(idle.score);
    expect(good.lives).toBeGreaterThan(0);
  });

  it('is deterministic, round-trips and passes conformance', () => {
    let a = start();
    let b = start();
    for (let i = 0; i < 200; i += 1) {
      a = play(a, follow(a), 0).state;
      b = play(b, follow(b), 0).state;
    }
    expect(a.ball).toEqual(b.ball);
    expect(serializer.deserialize(serializer.serialize(a), 1).ball).toEqual(a.ball);
    expect(runConformance(definition, { playouts: 1, maxPlies: 5000 }).failures).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  }, 120_000);
});
