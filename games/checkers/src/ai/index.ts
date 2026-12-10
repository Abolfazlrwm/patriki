/**
 * Checkers AI: alpha-beta search (SDK) over material (man 100, king 170), advancement of men,
 * keeping the back row and central control. Captures are searched first. Depth: easy 2 with random
 * choice among the better moves, medium 4, hard 6, expert 8 (all bounded by the time budget).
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
  legalMoves,
  movePiece,
  ownerOf,
  type CheckersAction,
  type CheckersView,
  type Piece,
  type Seat,
} from '../engine/rules.js';

interface Node {
  readonly board: readonly Piece[];
  readonly mover: Seat;
}

function score(board: readonly Piece[], seat: Seat): number {
  let total = 0;
  board.forEach((piece, cell) => {
    const owner = ownerOf(piece);
    if (owner === null) return;
    const row = Math.floor(cell / 8);
    const column = cell % 8;
    let value = piece === 2 || piece === 4 ? 170 : 100;
    if (piece === 1) value += (7 - row) * 3 + (row === 7 ? 8 : 0);
    if (piece === 3) value += row * 3 + (row === 0 ? 8 : 0);
    if (column >= 2 && column <= 5 && row >= 2 && row <= 5) value += 4;
    total += owner === seat ? value : -value;
  });
  return total;
}

const problem: SearchProblem<Node, readonly number[]> = {
  actions: (node) => legalMoves(node.board, node.mover).sort((a, b) => b.length - a.length),
  play: (node, path) => ({ board: movePiece(node.board, path).board, mover: node.mover === 0 ? 1 : 0 }),
  mover: (node) => node.mover,
  terminal: (node) => (legalMoves(node.board, node.mover).length === 0 ? -WIN_SCORE : null),
  evaluate: (node) => score(node.board, node.mover),
};

const DEPTH: Record<Difficulty, number> = { easy: 2, medium: 4, hard: 6, expert: 8 };

export function choosePath(
  view: CheckersView,
  difficulty: Difficulty,
  seed: number,
  timeMs = 1500,
): readonly number[] {
  const legal = legalMoves(view.board, view.turn);
  if (legal.length === 0) throw new Error('No legal move');
  if (difficulty === 'easy' && aiRandom(seed)() < 0.35)
    return legal[Math.floor(aiRandom(seed + 3)() * legal.length)] ?? legal[0] ?? [];
  return searchBestAction(
    problem,
    { board: view.board, mover: view.turn },
    { maxDepth: DEPTH[difficulty], timeMs },
  ).action;
}

export function createAI(difficulty: Difficulty): GameAI<CheckersView, CheckersAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve({
            type: 'move',
            path: [...choosePath(request.observation, difficulty, request.seed, request.budget.timeMs)],
          }),
  };
}

export const aiFactory: GameAIFactory<CheckersView, CheckersAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
