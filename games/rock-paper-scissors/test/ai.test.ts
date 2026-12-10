import { describe, expect, it } from 'vitest';
import { aiFactory, chooseFor } from '../src/ai/index.js';
import { initialState, play, viewOf, type Choice, type RockPaperScissorsState } from '../src/index.js';

function history(opponent: readonly Choice[]): RockPaperScissorsState {
  let state = initialState(5);
  if (!state) throw new Error('setup');
  for (const choice of opponent) {
    // Seat 0 is the AI under test (always rock here); the score cap is never reached because the
    // match is best of 5 and the history below is short or tied.
    state = play(
      play(state, { type: 'choose', choice: 'rock' }, 0).state,
      { type: 'choose', choice },
      1,
    ).state;
  }
  return state;
}

describe('rock-paper-scissors AI', () => {
  it('exploits a habit: medium counters the most frequent choice', () => {
    const state = history(['rock', 'rock', 'rock']);
    expect(chooseFor(viewOf(state, { kind: 'seat', seat: 0 }), 0, 'medium', 1)).toBe('paper');
  });

  it('hard predicts what usually follows the last choice', () => {
    // After rock the opponent played paper twice; the last choice is rock → predict paper → play scissors.
    const state = history(['rock', 'paper', 'rock', 'paper', 'rock']);
    expect(chooseFor(viewOf(state, { kind: 'seat', seat: 0 }), 0, 'hard', 3)).toBe('scissors');
  });

  it('always returns a valid choice and never needs the hidden current choice', async () => {
    const state = play(history([]), { type: 'choose', choice: 'scissors' }, 1).state;
    const view = viewOf(state, { kind: 'seat', seat: 0 });
    expect(JSON.stringify(view)).not.toContain('scissors');
    for (const level of ['easy', 'medium', 'hard', 'expert'] as const) {
      const action = await aiFactory
        .create(level)
        .chooseAction({ observation: view, seat: 0, seed: 9, budget: { timeMs: 10 } });
      expect(['rock', 'paper', 'scissors']).toContain(action.choice);
    }
  });
});
