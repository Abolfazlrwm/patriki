/**
 * Generic game-tree search for AI opponents (GAME_SDK.md §9): iterative-deepening negamax with
 * alpha-beta pruning, node and time budgets, and support for extra turns (the same side moving
 * again, as in Mancala or Dots and Boxes). Games describe their tree; they never share search code.
 */

export interface SearchProblem<S, A> {
  /** Legal actions of the side to move, best-first if possible (ordering speeds up pruning). */
  actions(state: S): readonly A[];
  /** Pure: the state after `action`. */
  play(state: S, action: A): S;
  /** Identifies the side to move; used to detect extra turns. */
  mover(state: S): number;
  /** Terminal score from the mover's point of view, or null when the game continues. */
  terminal(state: S): number | null;
  /** Heuristic score from the mover's point of view. */
  evaluate(state: S): number;
}

export interface SearchOptions {
  readonly maxDepth: number;
  readonly timeMs: number;
  readonly maxNodes?: number;
  /** Clock in milliseconds; injected by tests. Defaults to `performance.now()`. */
  readonly now?: () => number;
  readonly signal?: { readonly aborted: boolean };
}

export interface SearchResult<A> {
  readonly action: A;
  readonly score: number;
  readonly depth: number;
  readonly nodes: number;
}

/** Scores at or beyond this magnitude are wins or losses. */
export const WIN_SCORE = 1_000_000;

class BudgetExceeded extends Error {}

/** Best action for the side to move; throws when there is no legal action. */
export function searchBestAction<S, A>(
  problem: SearchProblem<S, A>,
  root: S,
  options: SearchOptions,
): SearchResult<A> {
  const actions = problem.actions(root);
  const first = actions[0];
  if (first === undefined) throw new Error('No legal action to search');
  // Date.now (not performance.now) keeps the SDK free of DOM and Node typings.
  const now = options.now ?? (() => Date.now());
  const deadline = now() + options.timeMs;
  const maxNodes = options.maxNodes ?? Infinity;
  let nodes = 0;
  const tick = () => {
    nodes += 1;
    if (nodes > maxNodes || options.signal?.aborted) throw new BudgetExceeded();
    if ((nodes & 255) === 0 && now() > deadline) throw new BudgetExceeded();
  };
  const rootMover = problem.mover(root);

  const negamax = (state: S, depth: number, alpha: number, beta: number, ply: number): number => {
    tick();
    const terminal = problem.terminal(state);
    if (terminal !== null) return terminal > 0 ? terminal - ply : terminal < 0 ? terminal + ply : 0;
    if (depth <= 0) return problem.evaluate(state);
    const moves = problem.actions(state);
    if (moves.length === 0) return problem.evaluate(state);
    const mover = problem.mover(state);
    let best = -Infinity;
    let a = alpha;
    for (const move of moves) {
      const next = problem.play(state, move);
      const same = problem.mover(next) === mover;
      const score = same
        ? negamax(next, depth - 1, a, beta, ply + 1)
        : -negamax(next, depth - 1, -beta, -a, ply + 1);
      if (score > best) best = score;
      if (best > a) a = best;
      if (a >= beta) break;
    }
    return best;
  };

  let best: SearchResult<A> = { action: first, score: -Infinity, depth: 0, nodes: 0 };
  let ordered: A[] = [...actions];
  for (let depth = 1; depth <= options.maxDepth; depth += 1) {
    try {
      let bestScore = -Infinity;
      let bestAction: A = ordered[0] ?? first;
      let alpha = -Infinity;
      const scored: { action: A; score: number }[] = [];
      for (const action of ordered) {
        const next = problem.play(root, action);
        const same = problem.mover(next) === rootMover;
        const score = same
          ? negamax(next, depth - 1, alpha, Infinity, 1)
          : -negamax(next, depth - 1, -Infinity, -alpha, 1);
        scored.push({ action, score });
        if (score > bestScore) {
          bestScore = score;
          bestAction = action;
        }
        if (score > alpha) alpha = score;
      }
      best = { action: bestAction, score: bestScore, depth, nodes };
      // Search the best moves first next time (a stable sort keeps the game's own order for ties).
      ordered = scored.sort((x, y) => y.score - x.score).map((entry) => entry.action);
      if (Math.abs(bestScore) >= WIN_SCORE - 1000) break;
    } catch (error) {
      if (error instanceof BudgetExceeded) break;
      throw error;
    }
  }
  return { ...best, nodes };
}
