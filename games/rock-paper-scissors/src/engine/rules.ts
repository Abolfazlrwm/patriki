import {
  drawResult,
  winResult,
  type GameEvent,
  type GameRules,
  type GameStatus,
  type JsonValue,
  type LoggedAction,
  type RngState,
  type SeatIndex,
  type Validation,
  type Viewer,
} from '@patriki/game-sdk';

/**
 * Rock Paper Scissors, best of 1, 3 or 5. Both players choose at the same time; a choice stays
 * hidden from the opponent (and from spectators) until both have chosen. Tied rounds are replayed.
 * After 30 rounds without a match winner the game is a draw (a safety bound for endless ties).
 */
export type Seat = 0 | 1;
export type Choice = 'rock' | 'paper' | 'scissors';
export interface RockPaperScissorsConfig {
  readonly bestOf: 1 | 3 | 5;
}
export type RockPaperScissorsAction = { readonly type: 'choose'; readonly choice: Choice };

export type Round = {
  readonly choices: readonly [Choice, Choice];
  readonly winner: Seat | null;
};

export interface RockPaperScissorsState {
  readonly bestOf: number;
  readonly pending: readonly [Choice | null, Choice | null];
  readonly rounds: readonly Round[];
  readonly score: readonly [number, number];
  readonly log: readonly LoggedAction<RockPaperScissorsAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface RockPaperScissorsView {
  readonly bestOf: number;
  readonly target: number;
  /** Your own choice this round (seat viewers only); never the opponent's. */
  readonly yourChoice: Choice | null;
  /** Which seats have already chosen this round (choices themselves stay hidden). */
  readonly chosen: readonly [boolean, boolean];
  readonly rounds: readonly Round[];
  readonly score: readonly [number, number];
  readonly over: boolean;
}

export type RockPaperScissorsEvent = GameEvent &
  (
    | { readonly type: 'choice.made'; readonly data: { readonly seat: Seat } }
    | { readonly type: 'round.revealed'; readonly data: Round }
  );

export const MAX_ROUNDS = 30;
export const RESULT_KEYS = {
  match: 'rock-paper-scissors.result.match',
  draw: 'rock-paper-scissors.result.draw',
} as const;
export const ERROR_CODES = {
  finished: 'rock-paper-scissors.finished',
  alreadyChosen: 'rock-paper-scissors.already-chosen',
} as const;

/** Which choice beats which. */
export const BEATS: Readonly<Record<Choice, Choice>> = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
export const roundWinner = (a: Choice, b: Choice): Seat | null => (a === b ? null : BEATS[a] === b ? 0 : 1);

const target = (bestOf: number) => Math.floor(bestOf / 2) + 1;

export function initialState(
  setup: JsonValue = 3,
  _origin: RngState | null = null,
): RockPaperScissorsState | null {
  if (setup !== 1 && setup !== 3 && setup !== 5) return null;
  return { bestOf: setup, pending: [null, null], rounds: [], score: [0, 0], log: [], setup, origin: null };
}

export const isOver = (state: RockPaperScissorsState): boolean =>
  state.score[0] >= target(state.bestOf) ||
  state.score[1] >= target(state.bestOf) ||
  state.rounds.length >= MAX_ROUNDS;

export function validate(
  state: RockPaperScissorsState,
  _action: RockPaperScissorsAction,
  actor: number,
): Validation {
  if (isOver(state)) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== 0 && actor !== 1) return { ok: false, code: ERROR_CODES.alreadyChosen };
  if (state.pending[actor] !== null) return { ok: false, code: ERROR_CODES.alreadyChosen };
  return { ok: true };
}

export function play(
  state: RockPaperScissorsState,
  action: RockPaperScissorsAction,
  actor: SeatIndex,
): { state: RockPaperScissorsState; events: RockPaperScissorsEvent[] } {
  const seat: Seat = actor === 1 ? 1 : 0;
  const pending: [Choice | null, Choice | null] = [state.pending[0], state.pending[1]];
  pending[seat] = action.choice;
  const events: RockPaperScissorsEvent[] = [{ type: 'choice.made', data: { seat } }];
  const log = [...state.log, { seat, action }];
  const [a, b] = pending;
  if (a === null || b === null) return { state: { ...state, pending, log }, events };
  const winner = roundWinner(a, b);
  const round: Round = { choices: [a, b], winner };
  events.push({ type: 'round.revealed', data: round });
  const score: [number, number] = [state.score[0], state.score[1]];
  if (winner !== null) score[winner] += 1;
  return { state: { ...state, pending: [null, null], rounds: [...state.rounds, round], score, log }, events };
}

export const replayStep = (
  state: RockPaperScissorsState,
  seat: number,
  action: RockPaperScissorsAction,
): RockPaperScissorsState | null =>
  validate(state, action, seat).ok ? play(state, action, seat).state : null;

export function viewOf(state: RockPaperScissorsState, viewer: Viewer): RockPaperScissorsView {
  const own =
    viewer.kind === 'seat' && (viewer.seat === 0 || viewer.seat === 1) ? state.pending[viewer.seat] : null;
  return {
    bestOf: state.bestOf,
    target: target(state.bestOf),
    yourChoice: viewer.kind === 'authority' ? null : own,
    chosen: [state.pending[0] !== null, state.pending[1] !== null],
    rounds: state.rounds,
    score: state.score,
    over: isOver(state),
  };
}

function status(state: RockPaperScissorsState): GameStatus {
  if (!isOver(state)) return { phase: 'ongoing' };
  const stats = { rounds: state.rounds.length };
  const need = target(state.bestOf);
  if (state.score[0] >= need) return { phase: 'finished', result: winResult(0, 2, RESULT_KEYS.match, stats) };
  if (state.score[1] >= need) return { phase: 'finished', result: winResult(1, 2, RESULT_KEYS.match, stats) };
  return { phase: 'finished', result: drawResult(2, RESULT_KEYS.draw, stats) };
}

export const rules: GameRules<
  RockPaperScissorsConfig,
  RockPaperScissorsState,
  RockPaperScissorsAction,
  RockPaperScissorsView,
  RockPaperScissorsEvent
> = {
  setup: ({ config }) => {
    const state = initialState(config.bestOf);
    if (!state) throw new Error('rock-paper-scissors setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) =>
    isOver(state) ? [] : ([0, 1] as const).filter((seat) => state.pending[seat] === null),
  validate: (state, action, actor) => validate(state, action, actor),
  apply: (state, action, actor) => play(state, action, actor),
  view: viewOf,
  status,
  legalActions: (state, actor) =>
    validate(state, { type: 'choose', choice: 'rock' }, actor).ok
      ? (['rock', 'paper', 'scissors'] as const).map((choice) => ({ type: 'choose' as const, choice }))
      : [],
};
