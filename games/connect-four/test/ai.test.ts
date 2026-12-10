import { describe, expect, it } from 'vitest';
import { aiFactory, chooseColumn, evaluate } from '../src/ai/search.js';
import { initialState, playColumn, rules, viewOf, type ConnectFourState } from '../src/index.js';

const playAll = (columns: readonly number[]): ConnectFourState =>
  columns.reduce((state, column) => playColumn(state, column).state, initialState());

describe('connect-four AI', () => {
  it('always returns a legal column at every difficulty', async () => {
    let state = initialState();
    let seed = 1;
    while (rules.activeSeats(state).length > 0) {
      const difficulty = (['easy', 'medium', 'hard'] as const)[state.moves.length % 3] ?? 'easy';
      const action = await aiFactory.create(difficulty).chooseAction({
        observation: viewOf(state),
        seat: state.turn,
        // Legality, not strength, is under test: a small node budget keeps this fast on busy CI machines.
        budget: { timeMs: 1000, maxNodes: 20_000 },
        seed: seed++,
      });
      expect(rules.validate(state, action, state.turn, { now: 0 })).toEqual({ ok: true });
      state = playColumn(state, action.column).state;
    }
    expect(rules.status(state).phase).toBe('finished');
  });

  it('takes an immediate win even at the easiest level', () => {
    // Seat 0 has three in column 2; seat 1 has played elsewhere.
    const state = playAll([2, 5, 2, 5, 2, 6]);
    for (let seed = 1; seed <= 20; seed += 1) {
      expect(chooseColumn(viewOf(state), { difficulty: 'easy', seed }).column).toBe(2);
    }
  });

  it('blocks an immediate threat from medium upward', () => {
    // Seat 1 to move; seat 0 threatens to complete the bottom row at column 3.
    const state = playAll([0, 6, 1, 6, 2]);
    expect(state.turn).toBe(1);
    expect(chooseColumn(viewOf(state), { difficulty: 'medium', seed: 7 }).column).toBe(3);
    expect(chooseColumn(viewOf(state), { difficulty: 'hard', seed: 7 }).column).toBe(3);
  });

  it('is deterministic for the same position and seed', () => {
    const view = viewOf(playAll([3, 3, 2]));
    const first = chooseColumn(view, { difficulty: 'hard', seed: 42 });
    const second = chooseColumn(view, { difficulty: 'hard', seed: 42 });
    expect(second).toEqual(first);
  });

  it('stops deepening when the time budget runs out', () => {
    // A fake clock that advances 1 ms per reading; it is read once at the start and then every
    // 1024 positions, so a 20 ms budget allows at most 21 * 1024 positions.
    let clock = 0;
    const result = chooseColumn(viewOf(initialState()), {
      difficulty: 'expert',
      seed: 1,
      timeMs: 20,
      now: () => (clock += 1),
    });
    expect(result.nodes).toBeLessThanOrEqual(21 * 1024);
    expect(result.depth).toBeGreaterThanOrEqual(1);
    expect(result.depth).toBeLessThan(9);
    expect(result.column).toBeGreaterThanOrEqual(0);
  });

  it('respects the node budget', () => {
    const result = chooseColumn(viewOf(initialState()), { difficulty: 'expert', seed: 1, maxNodes: 2_000 });
    expect(result.nodes).toBeLessThanOrEqual(2_001);
    expect(result.column).toBeGreaterThanOrEqual(0);
  });

  it('beats a random player at medium difficulty', async () => {
    let aiWins = 0;
    for (let game = 0; game < 10; game += 1) {
      let state = initialState();
      let rng = 12345 + game;
      while (rules.activeSeats(state).length > 0) {
        let column: number;
        if (state.turn === 0) {
          column = (
            await aiFactory
              .create('medium')
              .chooseAction({ observation: viewOf(state), seat: 0, budget: { timeMs: 1000 }, seed: game })
          ).column;
        } else {
          const legal = rules.legalActions?.(state, 1) ?? [];
          rng = (rng * 1103515245 + 12345) % 2 ** 31;
          column = legal[rng % legal.length]?.column ?? 0;
        }
        state = playColumn(state, column).state;
      }
      if (state.winner === 0) aiWins += 1;
    }
    expect(aiWins).toBeGreaterThanOrEqual(9);
  });

  it('scores a position symmetrically for the two players', () => {
    const board = playAll([3, 2, 3]).board;
    expect(evaluate(board, 1)).toBe(-evaluate(board, 2));
  });
});
