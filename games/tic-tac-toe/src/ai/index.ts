/**
 * Tic-Tac-Toe AI. Expert and hard search the whole game tree (perfect play: they never lose).
 * Medium looks two moves ahead (takes wins, blocks threats). Easy takes an immediate win, blocks
 * half of the time and otherwise plays a random empty cell. The AI only reads its own view and
 * proposes an action; the authority validates it.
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
import { lineOf, type Cell, type TicTacToeAction, type TicTacToeView } from '../engine/rules.js';

interface Node {
  readonly board: readonly Cell[];
  readonly mover: 1 | 2;
}

const problem: SearchProblem<Node, number> = {
  actions: (node) =>
    lineOf(node.board) ? [] : [4, 0, 2, 6, 8, 1, 3, 5, 7].filter((cell) => node.board[cell] === 0),
  play: (node, cell) => ({
    board: node.board.map((value, index) => (index === cell ? node.mover : value)),
    mover: node.mover === 1 ? 2 : 1,
  }),
  mover: (node) => node.mover,
  // The previous mover completed a line: the side to move has lost.
  terminal: (node) => (lineOf(node.board) ? -WIN_SCORE : node.board.every((cell) => cell !== 0) ? 0 : null),
  evaluate: () => 0,
};

const DEPTH: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 9, expert: 9 };

/** Cell that completes a line for `mark`, if any. */
function finishing(board: readonly Cell[], mark: Cell): number | null {
  for (let cell = 0; cell < 9; cell += 1) {
    if (board[cell] !== 0) continue;
    if (lineOf(board.map((value, index) => (index === cell ? mark : value)))) return cell;
  }
  return null;
}

export function chooseCell(view: TicTacToeView, difficulty: Difficulty, seed: number, timeMs = 1000): number {
  const mover: 1 | 2 = view.turn === 0 ? 1 : 2;
  const empty = view.board.flatMap((cell, index) => (cell === 0 ? [index] : []));
  if (empty.length === 0) throw new Error('No empty cell');
  if (difficulty === 'easy') {
    const random = aiRandom(seed);
    const win = finishing(view.board, mover);
    if (win !== null) return win;
    const block = finishing(view.board, mover === 1 ? 2 : 1);
    if (block !== null && random() < 0.5) return block;
    return empty[Math.floor(random() * empty.length)] ?? empty[0] ?? 0;
  }
  return searchBestAction(problem, { board: view.board, mover }, { maxDepth: DEPTH[difficulty], timeMs })
    .action;
}

export function createAI(difficulty: Difficulty): GameAI<TicTacToeView, TicTacToeAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve({
            type: 'mark',
            cell: chooseCell(request.observation, difficulty, request.seed, request.budget.timeMs),
          }),
  };
}

export const aiFactory: GameAIFactory<TicTacToeView, TicTacToeAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
