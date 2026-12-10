/**
 * connect-four AI: iterative-deepening negamax with alpha-beta pruning and a window heuristic.
 * The AI only reads the view it is given and returns a column; the authority validates the
 * resulting action like any human move, so the AI can never change authoritative state itself.
 */
import type { AIRequest, Difficulty, GameAI, GameAIFactory } from '@patriki/game-sdk';
import { COLUMNS, CONNECT, ROWS, type Cell } from '../engine/board.js';
import type { ConnectFourAction, ConnectFourView } from '../engine/rules.js';

export interface SearchOptions {
  readonly difficulty: Difficulty;
  /** Reproducible randomness for the easy level. */
  readonly seed: number;
  /** Upper bound on searched positions; the deepest completed iteration is used. */
  readonly maxNodes?: number;
  /**
   * Thinking time in milliseconds, checked every 1024 positions; the deepest completed iteration
   * is used. Results are reproducible for a seed as long as this budget is not reached.
   */
  readonly timeMs?: number;
  /** Clock for `timeMs` (milliseconds); defaults to `performance.now()`. Injected by tests. */
  readonly now?: () => number;
}

export interface SearchResult {
  readonly column: number;
  readonly score: number;
  readonly depth: number;
  readonly nodes: number;
}

const LEVELS: Record<Difficulty, { depth: number; randomness: number; nodes: number }> = {
  easy: { depth: 1, randomness: 0.35, nodes: 5_000 },
  medium: { depth: 3, randomness: 0, nodes: 50_000 },
  hard: { depth: 6, randomness: 0, nodes: 400_000 },
  expert: { depth: 9, randomness: 0, nodes: 2_000_000 },
};

const ORDER = [3, 2, 4, 1, 5, 0, 6];
const WIN = 1_000_000;

class BudgetExceeded extends Error {}

interface Budget {
  nodes: number;
  readonly max: number;
  readonly deadline: number;
  readonly now: () => number;
}

const defaultClock = (): number => globalThis.performance.now();

export function chooseColumn(view: ConnectFourView, options: SearchOptions): SearchResult {
  const level = LEVELS[options.difficulty];
  const board = Int8Array.from(view.board);
  const me = view.turn === 0 ? 1 : 2;
  const open = ORDER.filter((column) => heightOf(board, column) < ROWS);
  if (open.length === 0 || view.winner !== null || view.draw) throw new Error('No move is possible');

  // Always take an immediate win; this keeps even the easiest level from looking broken.
  for (const column of open) {
    const row = play(board, column, me);
    const wins = connects(board, row, column);
    undo(board, row, column);
    if (wins) return { column, score: WIN, depth: 1, nodes: open.length };
  }

  const random = xorshift(options.seed);
  if (level.randomness > 0 && random() < level.randomness) {
    const column = open[Math.floor(random() * open.length)] ?? open[0] ?? 0;
    return { column, score: 0, depth: 0, nodes: 0 };
  }

  const now = options.now ?? defaultClock;
  const budget: Budget = {
    nodes: 0,
    max: options.maxNodes ?? level.nodes,
    deadline: options.timeMs === undefined ? Infinity : now() + options.timeMs,
    now,
  };
  let best: SearchResult = { column: open[0] ?? 0, score: -Infinity, depth: 0, nodes: 0 };
  for (let depth = 1; depth <= level.depth; depth += 1) {
    try {
      let bestScore = -Infinity;
      let bestColumn = open[0] ?? 0;
      let alpha = -Infinity;
      for (const column of open) {
        const row = play(board, column, me);
        const score = connects(board, row, column)
          ? WIN - 1
          : -negamax(board, depth - 1, -Infinity, -alpha, other(me), 1, budget);
        undo(board, row, column);
        if (score > bestScore) {
          bestScore = score;
          bestColumn = column;
        }
        alpha = Math.max(alpha, score);
      }
      best = { column: bestColumn, score: bestScore, depth, nodes: budget.nodes };
      if (bestScore >= WIN - 100) break;
    } catch (error) {
      if (error instanceof BudgetExceeded) break;
      throw error;
    }
  }
  return { ...best, nodes: budget.nodes };
}

function negamax(
  board: Int8Array,
  depth: number,
  alpha: number,
  beta: number,
  player: number,
  ply: number,
  budget: Budget,
): number {
  budget.nodes += 1;
  if (budget.nodes > budget.max) throw new BudgetExceeded();
  if ((budget.nodes & 1023) === 0 && budget.now() > budget.deadline) throw new BudgetExceeded();
  const open = ORDER.filter((column) => heightOf(board, column) < ROWS);
  if (open.length === 0) return 0;
  if (depth === 0) return evaluate(board, player);
  let best = -Infinity;
  let a = alpha;
  for (const column of open) {
    const row = play(board, column, player);
    const score = connects(board, row, column)
      ? WIN - ply - 1
      : -negamax(board, depth - 1, -beta, -a, other(player), ply + 1, budget);
    undo(board, row, column);
    if (score > best) best = score;
    if (best > a) a = best;
    if (a >= beta) break;
  }
  return best;
}

/** Heuristic score from `player`'s point of view; symmetric, as negamax requires. */
export function evaluate(board: ArrayLike<number>, player: number): number {
  return potential(board, player) - potential(board, other(player));
}

/** Centre control plus open windows of four that `player` could still complete. */
function potential(board: ArrayLike<number>, player: number): number {
  const opponent = other(player);
  let score = 0;
  for (let row = 0; row < ROWS; row += 1) {
    if (board[row * COLUMNS + 3] === player) score += 3;
  }
  for (const [dRow, dColumn] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ] as const) {
    for (let row = 0; row < ROWS; row += 1) {
      for (let column = 0; column < COLUMNS; column += 1) {
        const endRow = row + dRow * (CONNECT - 1);
        const endColumn = column + dColumn * (CONNECT - 1);
        if (endRow < 0 || endRow >= ROWS || endColumn < 0 || endColumn >= COLUMNS) continue;
        let mine = 0;
        let blocked = false;
        for (let k = 0; k < CONNECT; k += 1) {
          const cell = board[(row + dRow * k) * COLUMNS + column + dColumn * k];
          if (cell === player) mine += 1;
          else if (cell === opponent) blocked = true;
        }
        if (!blocked) score += mine === 3 ? 5 : mine === 2 ? 2 : 0;
      }
    }
  }
  return score;
}

function heightOf(board: Int8Array, column: number): number {
  let row = 0;
  while (row < ROWS && board[row * COLUMNS + column] !== 0) row += 1;
  return row;
}

function play(board: Int8Array, column: number, player: number): number {
  const row = heightOf(board, column);
  board[row * COLUMNS + column] = player;
  return row;
}

function undo(board: Int8Array, row: number, column: number): void {
  board[row * COLUMNS + column] = 0;
}

function connects(board: Int8Array, row: number, column: number): boolean {
  const player = board[row * COLUMNS + column];
  for (const [dRow, dColumn] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ] as const) {
    let count = 1;
    for (const sign of [-1, 1]) {
      let r = row + sign * dRow;
      let c = column + sign * dColumn;
      while (r >= 0 && r < ROWS && c >= 0 && c < COLUMNS && board[r * COLUMNS + c] === player) {
        count += 1;
        r += sign * dRow;
        c += sign * dColumn;
      }
    }
    if (count >= CONNECT) return true;
  }
  return false;
}

const other = (player: number): number => (player === 1 ? 2 : 1);

/** Small deterministic PRNG for AI variety (not used for game rules). */
function xorshift(seed: number): () => number {
  let x = seed >>> 0 || 0x9e3779b9;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 2 ** 32;
  };
}

export function createAI(difficulty: Difficulty): GameAI<ConnectFourView, ConnectFourAction> {
  return {
    chooseAction: (request: AIRequest<ConnectFourView, ConnectFourAction>) => {
      if (request.signal?.aborted) return Promise.reject(new Error('AI request was cancelled'));
      const options: SearchOptions = {
        difficulty,
        seed: request.seed,
        timeMs: request.budget.timeMs,
        ...(request.budget.maxNodes === undefined ? {} : { maxNodes: request.budget.maxNodes }),
      };
      const { column } = chooseColumn(request.observation, options);
      return Promise.resolve({ type: 'drop', column });
    },
  };
}

export const aiFactory: GameAIFactory<ConnectFourView, ConnectFourAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};

export type { Cell };
