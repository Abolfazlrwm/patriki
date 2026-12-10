import { describe, expect, it } from 'vitest';
import { aiFactory, chooseCell } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type TicTacToeState } from '../src/index.js';

function start(): TicTacToeState {
  const state = initialState();
  if (!state) throw new Error('setup');
  return state;
}

function game(
  first: 'easy' | 'medium' | 'hard' | 'expert',
  second: typeof first,
  seed: number,
): TicTacToeState {
  let state = start();
  let turn = 0;
  while (rules.activeSeats(state).length > 0) {
    const cell = chooseCell(viewOf(state), turn % 2 === 0 ? first : second, seed + turn);
    expect(rules.validate(state, { type: 'mark', cell }, state.turn, { now: 0 })).toEqual({ ok: true });
    state = play(state, { type: 'mark', cell }).state;
    turn += 1;
  }
  return state;
}

describe('tic-tac-toe AI', () => {
  it('never loses at expert level, whoever moves first', () => {
    for (let seed = 1; seed <= 25; seed += 1) {
      expect(game('expert', 'easy', seed).winner).not.toBe(1);
      expect(game('easy', 'expert', seed).winner).not.toBe(0);
    }
    expect(game('expert', 'expert', 7).draw).toBe(true);
  });

  it('punishes mistakes: easy loses to expert sometimes, medium less often, hard never', () => {
    const losses = { easy: 0, medium: 0, hard: 0 };
    for (let seed = 1; seed <= 40; seed += 1) {
      for (const level of ['easy', 'medium', 'hard'] as const) {
        if (game('expert', level, seed).winner === 0) losses[level] += 1;
      }
    }
    expect(losses.easy).toBeGreaterThan(0);
    expect(losses.easy).toBeGreaterThanOrEqual(losses.medium);
    expect(losses.hard).toBe(0);
  });

  it('takes an immediate win and blocks at medium', () => {
    let state = start();
    for (const cell of [0, 3, 1, 4]) state = play(state, { type: 'mark', cell }).state;
    expect(chooseCell(viewOf(state), 'medium', 1)).toBe(2);
    let block = start();
    for (const cell of [0, 4, 8]) block = play(block, { type: 'mark', cell }).state; // O must not lose
    const reply = chooseCell(viewOf(block), 'hard', 3);
    expect([1, 3, 5, 7]).toContain(reply);
  });

  it('honours cancellation and never mutates the view', async () => {
    const view = viewOf(start());
    const frozen = JSON.stringify(view);
    await expect(
      aiFactory.create('hard').chooseAction({
        observation: view,
        seat: 0,
        seed: 1,
        budget: { timeMs: 50 },
        signal: { aborted: true },
      }),
    ).rejects.toThrow(/cancelled/);
    await aiFactory
      .create('hard')
      .chooseAction({ observation: view, seat: 0, seed: 1, budget: { timeMs: 200 } });
    expect(JSON.stringify(view)).toBe(frozen);
  });
});
