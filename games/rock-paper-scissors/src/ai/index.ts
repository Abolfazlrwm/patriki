/**
 * Rock Paper Scissors AI. The AI never sees the opponent's current choice (its view hides it); it
 * only learns from revealed rounds.
 * - easy: uniformly random (the game-theoretically safe strategy, but it does not exploit habits);
 * - medium: plays what beats the opponent's most frequent choice so far;
 * - hard: first-order Markov prediction: what the opponent usually plays after their last choice;
 * - expert: switches between the medium and hard predictors depending on which would have won the
 *   most recent rounds, with a little randomness so it cannot be exploited by a fixed pattern.
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import type { Choice, RockPaperScissorsAction, RockPaperScissorsView } from '../engine/rules.js';

const CHOICES: readonly Choice[] = ['rock', 'paper', 'scissors'];
const COUNTER: Readonly<Record<Choice, Choice>> = { rock: 'paper', paper: 'scissors', scissors: 'rock' };

function mostFrequent(choices: readonly Choice[], random: () => number): Choice | null {
  if (choices.length === 0) return null;
  const counts = CHOICES.map((choice) => choices.filter((value) => value === choice).length);
  const max = Math.max(...counts);
  const top = CHOICES.filter((_, index) => counts[index] === max);
  return top[Math.floor(random() * top.length)] ?? null;
}

function markov(history: readonly Choice[], random: () => number): Choice | null {
  const last = history.at(-1);
  if (last === undefined) return null;
  const followers: Choice[] = [];
  for (let index = 0; index + 1 < history.length; index += 1) {
    const next = history[index + 1];
    if (history[index] === last && next !== undefined) followers.push(next);
  }
  return mostFrequent(followers, random);
}

export function chooseFor(
  view: RockPaperScissorsView,
  seat: number,
  difficulty: Difficulty,
  seed: number,
): Choice {
  const random = aiRandom(seed);
  const randomChoice = (): Choice => CHOICES[Math.floor(random() * 3)] ?? 'rock';
  const opponent = view.rounds.map((round) => round.choices[seat === 0 ? 1 : 0]);
  const predictFrequency = () => mostFrequent(opponent, random);
  const predictMarkov = () => markov(opponent, random);
  let prediction: Choice | null = null;
  if (difficulty === 'medium') prediction = predictFrequency();
  else if (difficulty === 'hard') prediction = predictMarkov() ?? predictFrequency();
  else if (difficulty === 'expert') {
    if (random() < 0.15) return randomChoice();
    let frequencyScore = 0;
    let markovScore = 0;
    for (let end = Math.max(1, opponent.length - 5); end < opponent.length; end += 1) {
      const past = opponent.slice(0, end);
      const actual = opponent[end];
      if (mostFrequent(past, () => 0) === actual) frequencyScore += 1;
      if (markov(past, () => 0) === actual) markovScore += 1;
    }
    prediction = markovScore >= frequencyScore ? (predictMarkov() ?? predictFrequency()) : predictFrequency();
  }
  return prediction ? COUNTER[prediction] : randomChoice();
}

export function createAI(difficulty: Difficulty): GameAI<RockPaperScissorsView, RockPaperScissorsAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve({
            type: 'choose',
            choice: chooseFor(request.observation, request.seat, difficulty, request.seed),
          }),
  };
}

export const aiFactory: GameAIFactory<RockPaperScissorsView, RockPaperScissorsAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
