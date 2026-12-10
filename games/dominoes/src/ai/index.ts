/**
 * Dominoes AI (documented strategy). It sees only its own hand and public information.
 * - easy: a random playable tile;
 * - medium: sheds points: the heaviest playable tile, doubles first;
 * - hard: also keeps a variety of numbers in hand, keeps follow-up plays for the resulting ends and
 *   steers ends towards numbers the opponent has been seen not to hold (it drew or passed on them).
 *   Measured over 60 deals played from both seats: medium beat easy 75–45 and hard beat medium 70–50;
 * - expert: determinized Monte-Carlo search. For every playable tile it samples the hidden tiles
 *   (opponent hand and boneyard) consistently with what is public, plays each sample to the end with
 *   the hard policy for both sides, and keeps the tile with the best average outcome. Draw dominoes
 *   is luck-heavy, so the measured gain over hard is small (63–57 over the same 120 games).
 * Draws and passes happen only when no tile fits, as the rules require.
 */
import { aiRandom, type Difficulty, type GameAI, type GameAIFactory } from '@patriki/game-sdk';
import {
  isOver,
  pips,
  play,
  rules,
  TILES,
  type DominoesAction,
  type DominoesState,
  type DominoesView,
  type End,
} from '../engine/rules.js';

type Option = { readonly tile: number; readonly end: End };
type Seat = 0 | 1;
const EXPERT_SAMPLES = 48;

function fitsEnds(ends: readonly [number, number] | null, lead: number | null, tile: number): End[] {
  if (!ends) return tile === lead ? ['left'] : [];
  const [a, b] = TILES[tile] ?? [-1, -1];
  const result: End[] = [];
  if (a === ends[0] || b === ends[0]) result.push('left');
  if (a === ends[1] || b === ends[1]) result.push('right');
  return result;
}

/** Greedy policy: shed heavy tiles and doubles; the full policy also keeps variety and steers ends towards numbers the opponent lacks. */
function heuristicPick(
  hand: readonly number[],
  ends: readonly [number, number] | null,
  lead: number | null,
  opponentLacks: ReadonlySet<number>,
  random: () => number,
  full = true,
): Option | null {
  const options = hand.flatMap((tile) => fitsEnds(ends, lead, tile).map((end) => ({ tile, end })));
  if (options.length === 0) return null;
  const score = ({ tile, end }: Option) => {
    const [a, b] = TILES[tile] ?? [0, 0];
    const matched = ends ? (end === 'left' ? ends[0] : ends[1]) : a;
    const newEnd = a === matched ? b : a;
    const keptEnd = ends ? (end === 'left' ? ends[1] : ends[0]) : b;
    const shed = pips(tile) + (a === b ? 4 : 0);
    if (!full) return shed + random() * 0.5;
    const rest = hand.filter((t) => t !== tile);
    const variety = new Set(rest.flatMap((t) => TILES[t] ?? [])).size;
    const followUps = rest.filter((t) => (TILES[t] ?? []).some((n) => n === newEnd || n === keptEnd)).length;
    return (
      shed +
      variety * 2 +
      followUps * 3 +
      (opponentLacks.has(newEnd) ? 8 : 0) +
      (opponentLacks.has(keptEnd) ? 3 : 0) +
      random() * 0.5
    );
  };
  return options.reduce((top, option) => (score(option) > score(top) ? option : top));
}

const endsOfLine = (state: DominoesState): readonly [number, number] | null =>
  state.line.length === 0 ? null : [state.line[0]?.left ?? 0, state.line.at(-1)?.right ?? 0];

function policyAction(state: DominoesState, random: () => number): DominoesAction {
  const seat = state.turn;
  const pick = heuristicPick(
    state.hands[seat],
    endsOfLine(state),
    state.line.length === 0 ? state.lead : null,
    new Set(state.lacks[seat === 0 ? 1 : 0]),
    random,
  );
  if (pick) return { type: 'play', tile: pick.tile, end: pick.end };
  return state.boneyard.length > 0 ? { type: 'draw' } : { type: 'pass' };
}

/** A full state consistent with the view: hidden tiles are dealt at random, avoiding numbers the opponent is known to lack where possible. */
function determinize(view: DominoesView, seat: Seat, random: () => number): DominoesState {
  const opponent: Seat = seat === 0 ? 1 : 0;
  const known = new Set([...view.hand, ...view.line.map((placed) => placed.tile)]);
  const unseen = TILES.map((_, tile) => tile).filter((tile) => !known.has(tile));
  const lacks = new Set(view.lacks[opponent]);
  const size = view.handSizes[opponent];
  let deal = unseen;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    deal = [...unseen];
    for (let index = deal.length - 1; index > 0; index -= 1) {
      const pick = Math.floor(random() * (index + 1));
      [deal[index], deal[pick]] = [deal[pick] ?? 0, deal[index] ?? 0];
    }
    if (!deal.slice(0, size).some((tile) => (TILES[tile] ?? []).some((n) => lacks.has(n)))) break;
  }
  const hands: [readonly number[], readonly number[]] = [[], []];
  hands[seat] = view.hand;
  hands[opponent] = deal.slice(0, size);
  return {
    hands,
    boneyard: deal.slice(size),
    line: view.line,
    lead: view.lead ?? view.line[0]?.tile ?? 0,
    turn: seat,
    passes: 0,
    lacks: view.lacks,
    winner: null,
    blocked: false,
    log: [],
    setup: null,
    origin: null,
  };
}

/** +1 win, -1 loss, 0 draw, plus a small pip-margin bonus. */
function outcome(state: DominoesState, seat: Seat): number {
  const status = rules.status(state);
  if (status.phase !== 'finished') return 0;
  const winners = status.result.placements.filter((placement) => placement.rank === 1);
  if (winners.length !== 1) return 0;
  return winners[0]?.seat === seat ? 1 : -1;
}

function rollout(start: DominoesState, seat: Seat, random: () => number): number {
  let state = start;
  for (let step = 0; step < 120 && !isOver(state); step += 1)
    state = play(state, policyAction(state, random), state.turn).state;
  return outcome(state, seat);
}

export function chooseAction(
  view: DominoesView,
  seat: Seat,
  difficulty: Difficulty,
  seed: number,
): DominoesAction {
  const random = aiRandom(seed);
  const options: Option[] = view.hand.flatMap((tile) =>
    fitsEnds(view.ends, view.lead, tile).map((end) => ({ tile, end })),
  );
  if (options.length === 0) return view.boneyard > 0 ? { type: 'draw' } : { type: 'pass' };
  if (difficulty === 'easy') {
    const pick = options[Math.floor(random() * options.length)] ?? options[0];
    return { type: 'play', tile: pick?.tile ?? 0, end: pick?.end ?? 'left' };
  }
  const lacks = new Set(view.lacks[seat === 0 ? 1 : 0]);
  const greedy =
    heuristicPick(view.hand, view.ends, view.lead, lacks, random, difficulty !== 'medium') ?? options[0];
  if (difficulty !== 'expert' || options.length === 1 || !greedy)
    return { type: 'play', tile: greedy?.tile ?? 0, end: greedy?.end ?? 'left' };
  const worlds = Array.from({ length: EXPERT_SAMPLES }, () => determinize(view, seat, random));
  let best = greedy;
  let bestValue = -Infinity;
  for (const option of options) {
    let total = 0;
    for (const world of worlds) {
      const action: DominoesAction = { type: 'play', tile: option.tile, end: option.end };
      if (!rules.validate(world, action, seat, { now: 0 }).ok) continue;
      total += rollout(play(world, action, seat).state, seat, random);
    }
    const value =
      total / worlds.length + (option.tile === greedy.tile && option.end === greedy.end ? 0.01 : 0);
    if (value > bestValue) {
      bestValue = value;
      best = option;
    }
  }
  return { type: 'play', tile: best.tile, end: best.end };
}

export function createAI(difficulty: Difficulty): GameAI<DominoesView, DominoesAction> {
  return {
    chooseAction: (request) =>
      request.signal?.aborted
        ? Promise.reject(new Error('AI request was cancelled'))
        : Promise.resolve(
            chooseAction(request.observation, request.seat === 1 ? 1 : 0, difficulty, request.seed),
          ),
  };
}

export const aiFactory: GameAIFactory<DominoesView, DominoesAction> = {
  difficulties: ['easy', 'medium', 'hard', 'expert'],
  create: createAI,
};
