/**
 * Ludo AI (documented strategy). It rolls when asked to roll; when moving, it tries every movable
 * token and scores the result.
 * - medium: fixed priorities: bring a token home, capture (more for advanced victims), leave the
 *   yard, land on a safe square, otherwise advance the leading token;
 * - easy: the medium score with heavy random noise;
 * - hard: scores the whole position after the move: own progress (home column and home weigh
 *   extra), minus the risk to each own token on the shared track (probability that an opposing
 *   token 1–6 squares behind rolls the distance, times what would be lost), minus opponents'
 *   progress (so captures count by how far the victim had come);
 * - expert: as hard, but the risk also counts two-roll threats (a 6 then the rest, 7–12 squares)
 *   and tokens waiting in the yard behind their start square.
 * Measured win rates over 100 two-player deals played from both seats: medium 67 %, hard 70 % and
 * expert 78 % against easy; expert 58 % against hard. Ludo is luck-heavy and hard is only level
 * with medium (51 %) head to head.
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import {
  HOME,
  LAST_TRACK,
  SAFE_SQUARES,
  squareOf,
  targetOf,
  TRACK,
  YARD,
  type LudoAction,
  type LudoView,
} from '../engine/rules.js';

type Tokens = readonly (readonly number[])[];
/** How much opponents' progress counts against the mover (captures gain this share of the victim's value). */
const OPPONENT_WEIGHT = 1;

/** Tokens after `seat` moves `token` by `die`, with captures applied. */
function moved(
  view: LudoView,
  seat: number,
  token: number,
  die: number,
): { tokens: Tokens; captured: number } {
  const tokens = view.tokens.map((own) => [...own]);
  const from = tokens[seat]?.[token] ?? YARD;
  const to = targetOf(from, die) ?? from;
  const mine = tokens[seat];
  if (mine) mine[token] = to;
  let captured = 0;
  const square = squareOf(view.colors[seat] ?? 0, to);
  if (square !== null && !SAFE_SQUARES.includes(square)) {
    tokens.forEach((own, other) => {
      if (other === seat) return;
      own.forEach((progress, index) => {
        if (squareOf(view.colors[other] ?? 0, progress) === square) {
          captured += progress + 1;
          own[index] = YARD;
        }
      });
    });
  }
  return { tokens, captured };
}

/** Probability that a token of `seat` on track square `square` is captured before its next move. */
function risk(view: LudoView, tokens: Tokens, seat: number, square: number, deep: boolean): number {
  if (SAFE_SQUARES.includes(square)) return 0;
  let safe = 1;
  tokens.forEach((own, other) => {
    if (other === seat) return;
    const color = view.colors[other] ?? 0;
    for (const progress of own) {
      if (progress === YARD) {
        if (!deep) continue;
        const distance = (square - color * 13 + TRACK) % TRACK;
        if (distance >= 1 && distance <= 6) safe *= 1 - 1 / 36;
        continue;
      }
      const from = squareOf(color, progress);
      if (from === null) continue;
      const distance = (square - from + TRACK) % TRACK;
      if (distance < 1 || progress + distance > LAST_TRACK) continue;
      if (distance <= 6) safe *= 1 - 1 / 6;
      else if (deep && distance <= 12) safe *= 1 - 1 / 36;
    }
  });
  return 1 - safe;
}

/** Value of a token: progress, with extra weight once it is safe in the home column and most at home. */
const tokenValue = (progress: number) =>
  progress === HOME ? 140 : progress > LAST_TRACK ? 70 + progress : progress === YARD ? 0 : 10 + progress;

function positionScore(view: LudoView, tokens: Tokens, seat: number, deep: boolean): number {
  let score = 0;
  for (const progress of tokens[seat] ?? []) {
    score += tokenValue(progress);
    const square = squareOf(view.colors[seat] ?? 0, progress);
    if (square !== null) score -= risk(view, tokens, seat, square, deep) * (tokenValue(progress) + 10);
  }
  tokens.forEach((own, other) => {
    if (other !== seat) for (const progress of own) score -= tokenValue(progress) * OPPONENT_WEIGHT;
  });
  return score;
}

function priorityScore(view: LudoView, seat: number, token: number, die: number): number {
  const from = view.tokens[seat]?.[token] ?? YARD;
  const to = targetOf(from, die) ?? from;
  const { captured } = moved(view, seat, token, die);
  const square = squareOf(view.colors[seat] ?? 0, to);
  let score = to;
  if (to === HOME) score += 100;
  if (captured > 0) score += 50 + captured;
  if (from === YARD) score += 40;
  if (square !== null && SAFE_SQUARES.includes(square)) score += 15;
  if (to > LAST_TRACK && from <= LAST_TRACK) score += 20;
  return score;
}

export function chooseAction(view: LudoView, seat: number, difficulty: Difficulty, seed: number): LudoAction {
  if (view.over || view.turn !== seat) throw new Error('ludo AI asked to act out of turn');
  if (view.phase === 'roll') return { type: 'roll' };
  const die = view.die ?? 0;
  const options = view.movable;
  if (options.length === 0) throw new Error('ludo AI has no movable token');
  const random = aiRandom(seed);
  const score = (token: number) => {
    if (difficulty === 'easy') return priorityScore(view, seat, token, die) + random() * 120;
    if (difficulty === 'medium') return priorityScore(view, seat, token, die) + random() * 0.1;
    return (
      positionScore(view, moved(view, seat, token, die).tokens, seat, difficulty === 'expert') +
      random() * 0.01
    );
  };
  let best = options[0] ?? 0;
  let bestScore = -Infinity;
  for (const token of options) {
    const value = score(token);
    if (value > bestScore) {
      bestScore = value;
      best = token;
    }
  }
  return { type: 'move', token: best };
}

export function createAI(difficulty: Difficulty): GameAI<LudoView, LudoAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve(chooseAction(request.observation, request.seat, difficulty, request.seed)),
  };
}

export const aiFactory: GameAIFactory<LudoView, LudoAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
