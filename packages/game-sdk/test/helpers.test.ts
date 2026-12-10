import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  drawResult,
  logSerializer,
  nextSeat,
  rngOrigin,
  scoreResult,
  SerializationError,
  searchBestAction,
  soloResult,
  winResult,
  type JsonValue,
  type ReplayableState,
  type SearchProblem,
} from '../src/index.js';

/** Take-away: remove 1–3 counters; whoever takes the last counter wins. */
interface Pile extends ReplayableState<{ readonly take: number }> {
  readonly left: number;
  readonly turn: number;
}
const actionSchema = z.object({ take: z.number().int().min(1).max(3) }).strict();
const initial = (setup: unknown): Pile | null =>
  typeof setup === 'number' && setup > 0 && setup < 100
    ? { left: setup, turn: 0, log: [], setup, origin: null }
    : null;
const step = (state: Pile, seat: number, action: { readonly take: number }): Pile | null =>
  seat !== state.turn || action.take > state.left
    ? null
    : {
        ...state,
        left: state.left - action.take,
        turn: 1 - state.turn,
        log: [...state.log, { seat, action }],
      };
const serializer = logSerializer<Pile, { readonly take: number }>({
  gameId: 'pile',
  actionSchema,
  initial,
  step,
  maxLog: 200,
  randomness: false,
});

describe('result helpers', () => {
  it('builds win, draw and score results with shared ranks', () => {
    expect(winResult(1, 3, 'r').placements).toEqual([
      { seat: 0, rank: 2 },
      { seat: 1, rank: 1 },
      { seat: 2, rank: 2 },
    ]);
    expect(drawResult(2, 'r').outcome).toBe('draw');
    expect(scoreResult([3, 5, 5], 'r').placements.map((p) => p.rank)).toEqual([3, 1, 1]);
    expect(scoreResult([4, 4], 'r').outcome).toBe('draw');
    expect(scoreResult([10, 2], 'r', { lowerIsBetter: true }).placements[1]?.rank).toBe(1);
    expect(nextSeat(3, 4)).toBe(0);
  });
});

describe('log serializer', () => {
  it('round-trips by replaying validated actions', () => {
    let state = initial(10);
    for (const take of [3, 2, 1]) state = state && step(state, state.turn, { take });
    if (!state) throw new Error('setup failed');
    const json = serializer.serialize(state);
    const restored = serializer.deserialize(JSON.parse(JSON.stringify(json)) as JsonValue, 1);
    expect(restored.left).toBe(4);
    expect(restored.turn).toBe(1);
  });

  it('rejects impossible logs, bad setups, bad versions and unexpected RNG data', () => {
    const bad =
      (json: unknown, version = 1) =>
      () =>
        serializer.deserialize(json as never, version);
    expect(bad({ v: 1, setup: 2, origin: null, log: [{ s: 0, a: { take: 3 } }] })).toThrow(
      SerializationError,
    );
    expect(bad({ v: 1, setup: 2, origin: null, log: [{ s: 1, a: { take: 1 } }] })).toThrow(/illegal/);
    expect(bad({ v: 1, setup: -1, origin: null, log: [] })).toThrow(/setup/);
    expect(bad({ v: 1, setup: 2, origin: null, log: [] }, 2)).toThrow(/version/);
    expect(bad({ v: 1, setup: 2, origin: rngOrigin('a'.repeat(64)), log: [] })).toThrow(/RNG/);
    expect(bad({ v: 1, setup: 2, origin: null, log: Array.from({ length: 201 }, () => ({})) })).toThrow(
      /too long/,
    );
  });
});

describe('searchBestAction', () => {
  const problem: SearchProblem<number, number> = {
    actions: (left) => [1, 2, 3].filter((take) => take <= left),
    play: (left, take) => left - take,
    // The mover alternates with every move; parity of the remaining counters identifies nothing,
    // so encode the mover in the tree depth instead: a fresh object per node is not needed here.
    mover: () => 0,
    terminal: (left) => (left === 0 ? -1_000_000 : null),
    evaluate: () => 0,
  };
  it('finds the winning take-away move (leave a multiple of four)', () => {
    // mover() is constant, so model alternation with the negamax sign by returning a different
    // mover for each state instead.
    const alternating: SearchProblem<{ left: number; side: number }, number> = {
      actions: (s) => problem.actions(s.left),
      play: (s, take) => ({ left: s.left - take, side: 1 - s.side }),
      mover: (s) => s.side,
      terminal: (s) => (s.left === 0 ? -1_000_000 : null),
      evaluate: () => 0,
    };
    for (const left of [5, 6, 7, 9, 10, 11]) {
      const result = searchBestAction(alternating, { left, side: 0 }, { maxDepth: 12, timeMs: 1000 });
      expect((left - result.action) % 4).toBe(0);
    }
  });

  it('respects the node budget and still returns a legal action', () => {
    const result = searchBestAction(problem, 30, { maxDepth: 30, timeMs: 1000, maxNodes: 50 });
    expect([1, 2, 3]).toContain(result.action);
    expect(() => searchBestAction(problem, 0, { maxDepth: 1, timeMs: 10 })).toThrow(/No legal action/);
  });

  it('describes single-player results with stats.won and an optional score', () => {
    expect(soloResult(true, 'x.solved', { score: 1200 })).toEqual({
      outcome: 'decisive',
      placements: [{ seat: 0, rank: 1, score: 1200 }],
      reasonKey: 'x.solved',
      stats: { won: true, score: 1200 },
    });
    expect(soloResult(false, 'x.lost', { stats: { moves: 3 } }).stats).toEqual({ moves: 3, won: false });
  });
});
