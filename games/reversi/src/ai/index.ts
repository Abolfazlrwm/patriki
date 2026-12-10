/**
 * Reversi AI: alpha-beta search (via the SDK) over a positional evaluation: square weights that
 * value corners and punish the squares next to empty corners, plus mobility and, near the end,
 * the disc count. Depth grows with difficulty; easy also randomizes among the better moves.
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
import { flipsFor, legalCells, type Disc, type ReversiAction, type ReversiView } from '../engine/rules.js';

const WEIGHTS = [
  100, -20, 10, 5, 5, 10, -20, 100, -20, -50, -2, -2, -2, -2, -50, -20, 10, -2, 1, 1, 1, 1, -2, 10, 5, -2, 1,
  0, 0, 1, -2, 5, 5, -2, 1, 0, 0, 1, -2, 5, 10, -2, 1, 1, 1, 1, -2, 10, -20, -50, -2, -2, -2, -2, -50, -20,
  100, -20, 10, 5, 5, 10, -20, 100,
];

interface Node {
  readonly board: readonly Disc[];
  readonly mover: 1 | 2;
}

function apply(node: Node, cell: number): Node {
  const board = [...node.board];
  board[cell] = node.mover;
  for (const flip of flipsFor(node.board, cell, node.mover)) board[flip] = node.mover;
  const other: 1 | 2 = node.mover === 1 ? 2 : 1;
  // Automatic pass: the same side moves again when the opponent has no move.
  return { board, mover: legalCells(board, other).length > 0 ? other : node.mover };
}

function evaluate(node: Node): number {
  const other: 1 | 2 = node.mover === 1 ? 2 : 1;
  let positional = 0;
  let mine = 0;
  let theirs = 0;
  node.board.forEach((disc, cell) => {
    if (disc === node.mover) {
      positional += WEIGHTS[cell] ?? 0;
      mine += 1;
    } else if (disc === other) {
      positional -= WEIGHTS[cell] ?? 0;
      theirs += 1;
    }
  });
  const mobility = legalCells(node.board, node.mover).length - legalCells(node.board, other).length;
  const empties = 64 - mine - theirs;
  return positional + mobility * 5 + (empties < 12 ? (mine - theirs) * 10 : 0);
}

const problem: SearchProblem<Node, number> = {
  actions: (node) => legalCells(node.board, node.mover).sort((a, b) => (WEIGHTS[b] ?? 0) - (WEIGHTS[a] ?? 0)),
  play: apply,
  mover: (node) => node.mover,
  terminal: (node) => {
    if (legalCells(node.board, node.mover).length > 0) return null;
    const other: 1 | 2 = node.mover === 1 ? 2 : 1;
    if (legalCells(node.board, other).length > 0) return null;
    const mine = node.board.filter((disc) => disc === node.mover).length;
    const theirs = node.board.filter((disc) => disc === other).length;
    return mine === theirs ? 0 : mine > theirs ? WIN_SCORE : -WIN_SCORE;
  },
  evaluate,
};

const DEPTH: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 4, expert: 6 };

export function chooseCell(view: ReversiView, difficulty: Difficulty, seed: number, timeMs = 1500): number {
  const mover: 1 | 2 = view.turn === 0 ? 1 : 2;
  const legal = legalCells(view.board, mover);
  if (legal.length === 0) throw new Error('No legal move');
  if (difficulty === 'easy' && aiRandom(seed)() < 0.4) {
    return legal[Math.floor(aiRandom(seed + 1)() * legal.length)] ?? legal[0] ?? 0;
  }
  return searchBestAction(problem, { board: view.board, mover }, { maxDepth: DEPTH[difficulty], timeMs })
    .action;
}

export function createAI(difficulty: Difficulty): GameAI<ReversiView, ReversiAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve({
            type: 'place',
            cell: chooseCell(request.observation, difficulty, request.seed, request.budget.timeMs),
          }),
  };
}

export const aiFactory: GameAIFactory<ReversiView, ReversiAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
