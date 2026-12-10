import {
  nextInt,
  rngOrigin,
  soloResult,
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
 * Mastermind. A secret code of `pegs` positions, each one of `colors` colours (repeats allowed),
 * must be found within `maxGuesses` guesses. After each guess the code-breaker learns how many pegs
 * have the right colour in the right place (black) and how many more have a right colour in the
 * wrong place (white).
 * - One player: the code comes from the session RNG.
 * - Two players: seat 0 sets the code (hidden from seat 1 until the end), seat 1 breaks it. The
 *   breaker wins by finding it in time, otherwise the maker wins.
 */
export type MastermindConfig = {
  readonly colors: number;
  readonly pegs: number;
  readonly maxGuesses: number;
};
export type MastermindAction =
  | { readonly type: 'set'; readonly code: readonly number[] }
  | { readonly type: 'guess'; readonly code: readonly number[] };
export interface Feedback {
  readonly black: number;
  readonly white: number;
}
export interface GuessRow extends Feedback {
  readonly code: readonly number[];
}

export interface MastermindState {
  readonly players: number;
  readonly colors: number;
  readonly pegs: number;
  readonly maxGuesses: number;
  readonly secret: readonly number[] | null;
  readonly guesses: readonly GuessRow[];
  readonly phase: 'setting' | 'guessing' | 'over';
  readonly solved: boolean;
  readonly log: readonly LoggedAction<MastermindAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface MastermindView {
  readonly players: number;
  readonly colors: number;
  readonly pegs: number;
  readonly maxGuesses: number;
  readonly guesses: readonly GuessRow[];
  readonly phase: 'setting' | 'guessing' | 'over';
  /** The secret, for the code-maker or once the game is over; otherwise null. */
  readonly secret: readonly number[] | null;
  readonly solved: boolean;
  readonly maker: number | null;
  readonly breaker: number;
}

export type MastermindEvent = GameEvent &
  (
    | { readonly type: 'code.set'; readonly data: { readonly seat: number } }
    | { readonly type: 'guess.scored'; readonly data: GuessRow & { readonly seat: number } }
  );

export const RESULT_KEYS = { cracked: 'mastermind.result.cracked', kept: 'mastermind.result.kept' } as const;
export const ERROR_CODES = {
  finished: 'mastermind.finished',
  notYourTurn: 'mastermind.not-your-turn',
  phase: 'mastermind.wrong-phase',
  badCode: 'mastermind.bad-code',
} as const;

export function score(secret: readonly number[], guess: readonly number[]): Feedback {
  let black = 0;
  const secretCounts = new Map<number, number>();
  const guessCounts = new Map<number, number>();
  secret.forEach((peg, index) => {
    if (guess[index] === peg) black += 1;
    else {
      secretCounts.set(peg, (secretCounts.get(peg) ?? 0) + 1);
      const g = guess[index] ?? -1;
      guessCounts.set(g, (guessCounts.get(g) ?? 0) + 1);
    }
  });
  let white = 0;
  for (const [peg, count] of guessCounts) white += Math.min(count, secretCounts.get(peg) ?? 0);
  return { black, white };
}

const breakerOf = (players: number) => (players === 1 ? 0 : 1);
const validCode = (state: Pick<MastermindState, 'colors' | 'pegs'>, code: readonly number[]) =>
  code.length === state.pegs && code.every((peg) => Number.isInteger(peg) && peg >= 0 && peg < state.colors);

function randomCode(rng: RngState, colors: number, pegs: number): number[] {
  const code: number[] = [];
  let state = rng;
  for (let i = 0; i < pegs; i += 1) {
    const [peg, next] = nextInt(state, colors);
    state = next;
    code.push(peg);
  }
  return code;
}

export function initialState(
  setup: JsonValue = null,
  origin: RngState | null = null,
): MastermindState | null {
  if (origin === null || typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const { players, colors, pegs, maxGuesses } = setup as Readonly<Record<string, JsonValue>>;
  if (players !== 1 && players !== 2) return null;
  if (typeof colors !== 'number' || typeof pegs !== 'number' || typeof maxGuesses !== 'number') return null;
  if (
    ![6, 8].includes(colors) ||
    ![4, 5].includes(pegs) ||
    maxGuesses < 6 ||
    maxGuesses > 12 ||
    !Number.isInteger(maxGuesses)
  )
    return null;
  return {
    players,
    colors,
    pegs,
    maxGuesses,
    secret: players === 1 ? randomCode(origin, colors, pegs) : null,
    guesses: [],
    phase: players === 1 ? 'guessing' : 'setting',
    solved: false,
    log: [],
    setup: { players, colors, pegs, maxGuesses },
    origin,
  };
}

export const activeSeat = (state: MastermindState): number | null =>
  state.phase === 'over' ? null : state.phase === 'setting' ? 0 : breakerOf(state.players);

export function validate(state: MastermindState, action: MastermindAction, actor: SeatIndex): Validation {
  if (state.phase === 'over') return { ok: false, code: ERROR_CODES.finished };
  if (actor !== activeSeat(state)) return { ok: false, code: ERROR_CODES.notYourTurn };
  if ((action.type === 'set') !== (state.phase === 'setting')) return { ok: false, code: ERROR_CODES.phase };
  return validCode(state, action.code) ? { ok: true } : { ok: false, code: ERROR_CODES.badCode };
}

export function play(
  state: MastermindState,
  action: MastermindAction,
  actor: SeatIndex,
): { state: MastermindState; events: MastermindEvent[] } {
  const log = [...state.log, { seat: actor, action }];
  if (action.type === 'set') {
    return {
      state: { ...state, secret: [...action.code], phase: 'guessing', log },
      events: [{ type: 'code.set', data: { seat: actor } }],
    };
  }
  const feedback = score(state.secret ?? [], action.code);
  const row: GuessRow = { code: [...action.code], ...feedback };
  const guesses = [...state.guesses, row];
  const solved = feedback.black === state.pegs;
  const over = solved || guesses.length >= state.maxGuesses;
  return {
    state: { ...state, guesses, solved, phase: over ? 'over' : 'guessing', log },
    events: [{ type: 'guess.scored', data: { ...row, seat: actor } }],
  };
}

export const replayStep = (
  state: MastermindState,
  seat: number,
  action: MastermindAction,
): MastermindState | null => (validate(state, action, seat).ok ? play(state, action, seat).state : null);

export function viewOf(state: MastermindState, viewer: Viewer): MastermindView {
  const maker = state.players === 2 ? 0 : null;
  const seesSecret =
    state.phase === 'over' || (viewer.kind === 'seat' && maker !== null && viewer.seat === maker);
  return {
    players: state.players,
    colors: state.colors,
    pegs: state.pegs,
    maxGuesses: state.maxGuesses,
    guesses: state.guesses,
    phase: state.phase,
    secret: seesSecret ? state.secret : null,
    solved: state.solved,
    maker,
    breaker: breakerOf(state.players),
  };
}

function status(state: MastermindState): GameStatus {
  if (state.phase !== 'over') return { phase: 'ongoing' };
  const stats = { guesses: state.guesses.length };
  const key = state.solved ? RESULT_KEYS.cracked : RESULT_KEYS.kept;
  if (state.players === 1)
    return {
      phase: 'finished',
      result: soloResult(state.solved, key, {
        score: state.solved ? state.maxGuesses - state.guesses.length + 1 : 0,
        stats,
      }),
    };
  return { phase: 'finished', result: winResult(state.solved ? 1 : 0, 2, key, stats) };
}

/** Every code for a colour count and length (used by the AI and tests; at most 8^5 codes). */
export function allCodes(colors: number, pegs: number): number[][] {
  const codes: number[][] = [];
  const total = colors ** pegs;
  for (let n = 0; n < total; n += 1) {
    const code: number[] = [];
    let rest = n;
    for (let i = 0; i < pegs; i += 1) {
      code.push(rest % colors);
      rest = Math.floor(rest / colors);
    }
    codes.push(code);
  }
  return codes;
}

export const rules: GameRules<
  MastermindConfig,
  MastermindState,
  MastermindAction,
  MastermindView,
  MastermindEvent
> = {
  setup: ({ seed, config, players }) => {
    const state = initialState(
      { players: players.length, colors: config.colors, pegs: config.pegs, maxGuesses: config.maxGuesses },
      rngOrigin(seed),
    );
    if (!state) throw new Error('mastermind setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => {
    const seat = activeSeat(state);
    return seat === null ? [] : [seat];
  },
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions: (state, actor) => {
    if (actor !== activeSeat(state)) return [];
    // A sample of codes (the full space can be 32,768): every colour repeated, then a few mixes.
    const sample: number[][] = [];
    for (let c = 0; c < state.colors; c += 1) sample.push(Array.from({ length: state.pegs }, () => c));
    for (let c = 0; c < state.colors; c += 1)
      sample.push(Array.from({ length: state.pegs }, (_, i) => (c + i) % state.colors));
    return sample.map((code) => ({
      type: state.phase === 'setting' ? ('set' as const) : ('guess' as const),
      code,
    }));
  },
};
