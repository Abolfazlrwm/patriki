/**
 * Gomoku AI. Candidate moves are empty points next to existing stones, ranked by a pattern score
 * (how many open windows of five a stone would extend for itself and block for the opponent).
 * Easy picks among the better candidates with randomness; medium plays the best-ranked point;
 * hard and expert run an alpha-beta search over the top candidates (depth 2 and 3). It always takes
 * a winning point and blocks an opponent's four.
 */
import {
  aiRandom,
  searchBestAction,
  WIN_SCORE,
  type Difficulty,
  type GameAI,
  type GameAIFactory,
  type SearchProblem,
} from '@patriki/game-sdk';
import {
  DIRECTIONS,
  lineThrough,
  SIZE,
  WIN_LENGTH,
  type GomokuAction,
  type GomokuView,
  type Stone,
} from '../engine/rules.js';

interface Node {
  readonly board: readonly Stone[];
  readonly mover: 1 | 2;
  readonly last: number;
}

const WEIGHTS = [0, 1, 12, 150, 2_500, 100_000];

/** Sum of window weights for `stone` over every window of five that contains `cell`. */
function windowsAt(board: readonly Stone[], cell: number, stone: Stone): number {
  const row = Math.floor(cell / SIZE);
  const column = cell % SIZE;
  let score = 0;
  for (const [dRow, dColumn] of DIRECTIONS) {
    for (let offset = -(WIN_LENGTH - 1); offset <= 0; offset += 1) {
      let mine = 0;
      let blocked = false;
      for (let k = 0; k < WIN_LENGTH; k += 1) {
        const r = row + (offset + k) * dRow;
        const c = column + (offset + k) * dColumn;
        if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) {
          blocked = true;
          break;
        }
        const value = board[r * SIZE + c];
        if (value === stone || r * SIZE + c === cell) mine += value === stone ? 1 : 0;
        else if (value !== 0) {
          blocked = true;
          break;
        }
      }
      if (!blocked) score += WEIGHTS[Math.min(WIN_LENGTH, mine + 1)] ?? 0;
    }
  }
  return score;
}

/** Empty points within two of a stone, ranked by attack + defence value (best first). */
export function candidates(board: readonly Stone[], mover: 1 | 2, limit: number): number[] {
  const opponent: Stone = mover === 1 ? 2 : 1;
  const near = new Set<number>();
  board.forEach((stone, cell) => {
    if (stone === 0) return;
    const row = Math.floor(cell / SIZE);
    const column = cell % SIZE;
    for (let dRow = -2; dRow <= 2; dRow += 1) {
      for (let dColumn = -2; dColumn <= 2; dColumn += 1) {
        const r = row + dRow;
        const c = column + dColumn;
        if (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === 0) near.add(r * SIZE + c);
      }
    }
  });
  if (near.size === 0) return [Math.floor(SIZE / 2) * SIZE + Math.floor(SIZE / 2)];
  return [...near]
    .map((cell) => ({ cell, score: windowsAt(board, cell, mover) * 1.1 + windowsAt(board, cell, opponent) }))
    .sort((a, b) => b.score - a.score || a.cell - b.cell)
    .slice(0, limit)
    .map((entry) => entry.cell);
}

function evaluate(board: readonly Stone[], mover: 1 | 2): number {
  // Value of the best attacking point minus the opponent's best attacking point.
  const opponent: 1 | 2 = mover === 1 ? 2 : 1;
  const best = (stone: 1 | 2) =>
    candidates(board, stone, 6).reduce((max, cell) => Math.max(max, windowsAt(board, cell, stone)), 0);
  return best(mover) * 1.2 - best(opponent);
}

function problem(width: number): SearchProblem<Node, number> {
  return {
    actions: (node) => (lineThrough(node.board, node.last) ? [] : candidates(node.board, node.mover, width)),
    play: (node, cell) => {
      const board = [...node.board];
      board[cell] = node.mover;
      return { board, mover: node.mover === 1 ? 2 : 1, last: cell };
    },
    mover: (node) => node.mover,
    terminal: (node) =>
      node.last >= 0 && lineThrough(node.board, node.last) ? -WIN_SCORE : node.board.includes(0) ? null : 0,
    evaluate: (node) => evaluate(node.board, node.mover),
  };
}

/** Point where `stone` would complete five, if any. */
function winningPoint(board: readonly Stone[], stone: Stone): number | null {
  for (const cell of candidates(board, stone === 1 ? 1 : 2, 40)) {
    const next = [...board];
    next[cell] = stone;
    if (lineThrough(next, cell)) return cell;
  }
  return null;
}

export function choosePoint(view: GomokuView, difficulty: Difficulty, seed: number, timeMs = 1500): number {
  const mover: 1 | 2 = view.turn === 0 ? 1 : 2;
  const board = view.board;
  if (!board.includes(0)) throw new Error('The board is full');
  const win = winningPoint(board, mover);
  if (win !== null) return win;
  const block = winningPoint(board, mover === 1 ? 2 : 1);
  if (block !== null) return block;
  const ranked = candidates(board, mover, 12);
  if (difficulty === 'easy') {
    const random = aiRandom(seed);
    const pool = ranked.slice(0, Math.min(ranked.length, 6));
    return pool[Math.floor(random() * pool.length)] ?? ranked[0] ?? 0;
  }
  if (difficulty === 'medium') return ranked[0] ?? 0;
  const depth = difficulty === 'hard' ? 2 : 3;
  const width = difficulty === 'hard' ? 8 : 10;
  return searchBestAction(
    problem(width),
    { board, mover, last: view.lastCell ?? -1 },
    { maxDepth: depth, timeMs },
  ).action;
}

export function createAI(difficulty: Difficulty): GameAI<GomokuView, GomokuAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve({
            type: 'place',
            cell: choosePoint(request.observation, difficulty, request.seed, request.budget.timeMs),
          }),
  };
}

export const aiFactory: GameAIFactory<GomokuView, GomokuAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
