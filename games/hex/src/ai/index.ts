/**
 * Hex AI (documented strategy). A position is scored by connection distance: how many empty cells
 * each side still needs to join its edges (a 0-1 breadth-first search where own stones cost 0 and
 * opposing stones block). The score for the mover is opponent distance minus own distance.
 * Candidate moves are empty cells next to existing stones (the centre on an empty board). Levels:
 * - easy: one-move look-ahead with random noise;
 * - medium: best one-move look-ahead;
 * - hard: alpha-beta search to depth 2 (time-bounded);
 * - expert: alpha-beta search to depth 3 (time-bounded).
 * On its first turn as Blue it swaps when Red's opening stone is close to the centre.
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
  connectionDistance,
  neighbours,
  winningChain,
  type HexAction,
  type HexView,
  type Seat,
} from '../engine/rules.js';

interface Node {
  readonly size: number;
  readonly board: readonly number[];
  readonly turn: Seat;
  readonly winner: Seat | null;
}

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

function candidates(node: Node): number[] {
  const { size, board } = node;
  const result = new Set<number>();
  board.forEach((value, cell) => {
    if (value === -1) return;
    for (const next of neighbours(size, cell)) if (board[next] === -1) result.add(next);
  });
  if (result.size === 0) {
    const centre = Math.floor(size / 2) * size + Math.floor(size / 2);
    if (board[centre] === -1) result.add(centre);
    else board.forEach((value, cell) => value === -1 && result.add(cell));
  }
  return [...result];
}

function score(node: Node, seat: Seat): number {
  const mine = connectionDistance(node.size, node.board, seat);
  const theirs = connectionDistance(node.size, node.board, other(seat));
  if (mine === 0) return WIN_SCORE / 2;
  if (theirs === 0) return -WIN_SCORE / 2;
  return (Number.isFinite(theirs) ? theirs : 50) - (Number.isFinite(mine) ? mine : 50);
}

const problem: SearchProblem<Node, number> = {
  actions: candidates,
  play: (node, cell) => {
    const board = [...node.board];
    board[cell] = node.turn;
    const won = winningChain(node.size, board, node.turn).length > 0;
    return { size: node.size, board, turn: other(node.turn), winner: won ? node.turn : null };
  },
  mover: (node) => node.turn,
  terminal: (node) => (node.winner === null ? null : node.winner === node.turn ? WIN_SCORE : -WIN_SCORE),
  evaluate: (node) => score(node, node.turn),
};

export function chooseAction(
  view: HexView,
  seat: Seat,
  difficulty: Difficulty,
  seed: number,
  timeMs = 1500,
): HexAction {
  const random = aiRandom(seed);
  const node: Node = { size: view.size, board: view.board, turn: seat, winner: view.winner };
  if (view.canSwap) {
    const red = view.board.findIndex((value) => value === 0);
    const centre = (view.size - 1) / 2;
    const distance = Math.max(
      Math.abs(Math.floor(red / view.size) - centre),
      Math.abs((red % view.size) - centre),
    );
    if (difficulty !== 'easy' && distance <= 1) return { type: 'swap' };
  }
  const moves = candidates(node);
  if (difficulty === 'easy' || difficulty === 'medium') {
    const noise = difficulty === 'easy' ? 3 : 0.01;
    let best = moves[0] ?? 0;
    let bestScore = -Infinity;
    for (const cell of moves) {
      const value = -problem.evaluate(problem.play(node, cell)) + random() * noise;
      if (value > bestScore) {
        bestScore = value;
        best = cell;
      }
    }
    return { type: 'place', cell: best };
  }
  const result = searchBestAction(problem, node, { maxDepth: difficulty === 'hard' ? 2 : 3, timeMs });
  return { type: 'place', cell: result.action };
}

export function createAI(difficulty: Difficulty): GameAI<HexView, HexAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve(
            chooseAction(
              request.observation,
              request.seat === 1 ? 1 : 0,
              difficulty,
              request.seed,
              Math.min(request.budget.timeMs, 2500),
            ),
          ),
  };
}

export const aiFactory: GameAIFactory<HexView, HexAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
