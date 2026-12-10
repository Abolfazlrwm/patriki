import type { Difficulty } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, candidates, chooseAction, isOwnEye } from '../src/ai/index.js';
import { areaScore, initialState, play, rules, viewOf, type GoAction, type GoState } from '../src/index.js';

const ctx = { now: 0 };
const start = (size = 9): GoState => initialState({ size }) as GoState;
const playAll = (state: GoState, moves: readonly (number | 'pass')[]) =>
  moves.reduce(
    (current, next) =>
      play(current, next === 'pass' ? { type: 'pass' } : { type: 'place', point: next }, current.turn).state,
    state,
  );

function game(levels: readonly [Difficulty, Difficulty], seed: number, timeMs = 60): GoState {
  let state = start();
  while (!state.over) {
    const seat = state.turn;
    const action: GoAction = chooseAction(
      viewOf(state, { kind: 'seat', seat }),
      seat,
      levels[seat] ?? 'easy',
      seed * 131 + state.moves,
      timeMs,
    );
    expect(rules.validate(state, action, seat, ctx)).toEqual({ ok: true });
    state = play(state, action, seat).state;
  }
  return state;
}

const margin = (state: GoState, seat: 0 | 1) => {
  const score = areaScore(state.size, state.board);
  return score[seat] - score[seat === 0 ? 1 : 0];
};

describe('go AI', () => {
  it('recognises own eyes and never fills them', () => {
    const board = Array.from({ length: 81 }, () => -1);
    for (const point of [1, 9, 11, 19]) board[point] = 0;
    expect(isOwnEye(9, board, 10, 0)).toBe(true);
    expect(isOwnEye(9, board, 10, 1)).toBe(false);
    const state = playAll(start(), [1, 'pass', 9, 'pass', 11, 'pass', 19, 'pass']);
    expect(candidates(viewOf(state, { kind: 'seat', seat: 0 }), 0).map((c) => c.point)).not.toContain(10);
  });

  it('captures a stone in atari and saves its own stone in atari', () => {
    // White stone at 40 surrounded on three sides by black: black (medium) should capture.
    const attack = playAll(start(), [31, 40, 39, 'pass', 41, 'pass']);
    expect(chooseAction(viewOf(attack, { kind: 'seat', seat: 0 }), 0, 'medium', 3)).toEqual({
      type: 'place',
      point: 49,
    });
    expect(chooseAction(viewOf(attack, { kind: 'seat', seat: 0 }), 0, 'hard', 3, 1500)).toEqual({
      type: 'place',
      point: 49,
    });
    // White to move instead: it should extend at 49 to escape.
    const defend = { ...attack, turn: 1 as const, passes: 0 };
    expect(chooseAction(viewOf(defend, { kind: 'seat', seat: 1 }), 1, 'medium', 3)).toEqual({
      type: 'place',
      point: 49,
    });
  });

  it('passes after the opponent passes when it is ahead', () => {
    const state = playAll(start(), [40, 'pass']);
    expect(margin(state, 0)).toBeGreaterThan(0);
    for (const level of ['easy', 'medium', 'hard', 'expert'] as const) {
      expect(chooseAction(viewOf(state, { kind: 'seat', seat: 0 }), 0, level, 1, 50)).toEqual({
        type: 'pass',
      });
    }
  });

  it('plays complete legal games that end, and stronger levels beat easy', () => {
    let mediumWins = 0;
    let hardWins = 0;
    for (let seed = 1; seed <= 2; seed += 1) {
      mediumWins += Number(margin(game(['medium', 'easy'], seed), 0) > 0);
      mediumWins += Number(margin(game(['easy', 'medium'], seed), 1) > 0);
    }
    hardWins += Number(margin(game(['hard', 'easy'], 1, 40), 0) > 0);
    hardWins += Number(margin(game(['easy', 'hard'], 2, 40), 1) > 0);
    expect(mediumWins).toBeGreaterThanOrEqual(3);
    expect(hardWins).toBeGreaterThanOrEqual(1);
  }, 120_000);

  it('honours cancellation and offers four levels', async () => {
    expect(aiFactory.difficulties).toEqual(['easy', 'medium', 'hard', 'expert']);
    const controller = new AbortController();
    controller.abort();
    await expect(
      aiFactory.create('expert').chooseAction({
        observation: viewOf(start(), { kind: 'seat', seat: 0 }),
        seat: 0,
        seed: 1,
        budget: { timeMs: 50 },
        signal: controller.signal,
      }),
    ).rejects.toThrow();
    await expect(
      aiFactory.create('hard').chooseAction({
        observation: viewOf(start(), { kind: 'seat', seat: 0 }),
        seat: 0,
        seed: 1,
        budget: { timeMs: 50 },
      }),
    ).resolves.toMatchObject({ type: 'place' });
  });
});
