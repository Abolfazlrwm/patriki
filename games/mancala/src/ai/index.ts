/**
 * Mancala AI: alpha-beta search over store difference, with extra turns handled as the same side
 * moving again. Depth: easy 1 (plus randomness), medium 3, hard 6, expert 9.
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
  PITS,
  pitIndex,
  sow,
  STORE,
  type MancalaAction,
  type MancalaView,
  type Seat,
} from '../engine/rules.js';

interface Node {
  readonly board: readonly number[];
  readonly mover: Seat;
  readonly over: boolean;
}

const problem: SearchProblem<Node, number> = {
  actions: (node) =>
    node.over ? [] : [5, 4, 3, 2, 1, 0].filter((pit) => (node.board[pitIndex(node.mover, pit)] ?? 0) > 0),
  play: (node, pit) => {
    const result = sow(node.board, node.mover, pit);
    const mover: Seat = result.over || result.extraTurn ? node.mover : node.mover === 0 ? 1 : 0;
    return { board: result.board, mover, over: result.over };
  },
  mover: (node) => node.mover,
  terminal: (node) => {
    if (!node.over) return null;
    const mine = node.board[STORE[node.mover]] ?? 0;
    const theirs = node.board[STORE[node.mover === 0 ? 1 : 0]] ?? 0;
    return mine === theirs ? 0 : mine > theirs ? WIN_SCORE : -WIN_SCORE;
  },
  evaluate: (node) =>
    (node.board[STORE[node.mover]] ?? 0) - (node.board[STORE[node.mover === 0 ? 1 : 0]] ?? 0),
};

const DEPTH: Record<Difficulty, number> = { easy: 1, medium: 3, hard: 6, expert: 9 };

export function choosePit(view: MancalaView, difficulty: Difficulty, seed: number, timeMs = 1500): number {
  const legal = Array.from({ length: PITS }, (_, pit) => pit).filter(
    (pit) => (view.board[pitIndex(view.turn, pit)] ?? 0) > 0,
  );
  if (legal.length === 0) throw new Error('No legal move');
  if (difficulty === 'easy' && aiRandom(seed)() < 0.5)
    return legal[Math.floor(aiRandom(seed + 7)() * legal.length)] ?? legal[0] ?? 0;
  return searchBestAction(
    problem,
    { board: view.board, mover: view.turn, over: view.over },
    { maxDepth: DEPTH[difficulty], timeMs },
  ).action;
}

export function createAI(difficulty: Difficulty): GameAI<MancalaView, MancalaAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve({
            type: 'sow',
            pit: choosePit(request.observation, difficulty, request.seed, request.budget.timeMs),
          }),
  };
}

export const aiFactory: GameAIFactory<MancalaView, MancalaAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
