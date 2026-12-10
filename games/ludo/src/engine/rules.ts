import {
  nextInt,
  rngOrigin,
  scoreResult,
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
 * Ludo for 2–4 players, four tokens each. The shared track has 52 squares; each colour enters it at
 * its own start square (13 squares apart) and, after 51 squares, turns into its private five-square
 * home column and then home (56 steps in total). With two players the opposite colours are used.
 *
 * A turn starts with a roll (an explicit action; the die comes from the session RNG). A 6 is needed
 * to bring a token out of the yard onto its start square. Tokens move exactly the number rolled and
 * must reach home exactly. Landing on a square with opposing tokens sends them back to their yard,
 * except on safe squares (the four start squares and the four star squares, 8 steps after each
 * start), where tokens of different colours may share. Rolling a 6, capturing or bringing a token
 * home earns another roll; a third 6 in a row forfeits the turn. If no token can move, the turn
 * passes automatically. The first player to bring all four tokens home wins.
 *
 * House rule (documented in the rules text): to keep every session finite, a game that reaches
 * ACTION_LIMIT actions ends and the players are ranked by total progress.
 */
export type LudoConfig = Readonly<Record<string, never>>;
export type LudoAction = { readonly type: 'roll' } | { readonly type: 'move'; readonly token: number };

export const TRACK = 52;
export const HOME = 56;
/** Progress 0..50 is on the shared track, 51..55 the home column, 56 home. */
export const LAST_TRACK = 50;
export const YARD = -1;
export const TOKENS = 4;
export const ACTION_LIMIT = 4000;
export const SAFE_SQUARES: readonly number[] = [0, 8, 13, 21, 26, 34, 39, 47];

export interface LudoState {
  readonly players: number;
  /** Board colour (0–3) of each seat. */
  readonly colors: readonly number[];
  /** Progress of every token per seat: -1 in the yard, 0–55 on the way, 56 home. */
  readonly tokens: readonly (readonly number[])[];
  readonly turn: number;
  readonly phase: 'roll' | 'move';
  readonly die: number | null;
  readonly sixes: number;
  readonly rng: RngState;
  readonly winner: number | null;
  readonly limitReached: boolean;
  readonly log: readonly LoggedAction<LudoAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface LudoView {
  readonly players: number;
  readonly colors: readonly number[];
  readonly tokens: readonly (readonly number[])[];
  readonly turn: number;
  readonly phase: 'roll' | 'move';
  readonly die: number | null;
  readonly sixes: number;
  /** Tokens the player to move may move with the current die. */
  readonly movable: readonly number[];
  readonly over: boolean;
  readonly winner: number | null;
}

export type LudoEvent = GameEvent &
  (
    | { readonly type: 'die.rolled'; readonly data: { readonly seat: number; readonly value: number } }
    | {
        readonly type: 'token.moved';
        readonly data: {
          readonly seat: number;
          readonly token: number;
          readonly from: number;
          readonly to: number;
          readonly captured: readonly { readonly seat: number; readonly token: number }[];
        };
      }
    | {
        readonly type: 'turn.passed';
        readonly data: { readonly seat: number; readonly reason: 'no-move' | 'three-sixes' };
      }
  );

export const RESULT_KEYS = { home: 'ludo.result.home', limit: 'ludo.result.limit' } as const;
export const ERROR_CODES = {
  finished: 'ludo.finished',
  notYourTurn: 'ludo.not-your-turn',
  mustRoll: 'ludo.must-roll',
  mustMove: 'ludo.must-move',
  badToken: 'ludo.bad-token',
  cannotMove: 'ludo.cannot-move',
} as const;

const COLOR_SETS: Readonly<Record<number, readonly number[]>> = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

/** Absolute track square (0–51) of a token of `color` at `progress`, or null off the shared track. */
export const squareOf = (color: number, progress: number): number | null =>
  progress < 0 || progress > LAST_TRACK ? null : (color * 13 + progress) % TRACK;

/** Where a token would land with `die`, or null when it cannot move. */
export function targetOf(progress: number, die: number): number | null {
  if (progress === YARD) return die === 6 ? 0 : null;
  if (progress >= HOME) return null;
  const target = progress + die;
  return target <= HOME ? target : null;
}

export function movableTokens(state: Pick<LudoState, 'tokens' | 'turn' | 'die' | 'phase'>): number[] {
  if (state.phase !== 'move' || state.die === null) return [];
  const own = state.tokens[state.turn] ?? [];
  return own.flatMap((progress, token) => (targetOf(progress, state.die ?? 0) === null ? [] : [token]));
}

export function initialState(setup: JsonValue = null, origin: RngState | null = null): LudoState | null {
  if (typeof setup !== 'object' || setup === null || Array.isArray(setup) || origin === null) return null;
  const players = (setup as Readonly<Record<string, JsonValue>>)['players'];
  if (typeof players !== 'number' || !Number.isInteger(players)) return null;
  const colors = COLOR_SETS[players];
  if (!colors) return null;
  return {
    players,
    colors,
    tokens: Array.from({ length: players }, () => Array.from({ length: TOKENS }, () => YARD)),
    turn: 0,
    phase: 'roll',
    die: null,
    sixes: 0,
    rng: origin,
    winner: null,
    limitReached: false,
    log: [],
    setup: { players },
    origin,
  };
}

export const isOver = (state: LudoState): boolean => state.winner !== null || state.limitReached;

export function validate(state: LudoState, action: LudoAction, actor: SeatIndex): Validation {
  if (isOver(state)) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (action.type === 'roll')
    return state.phase === 'roll' ? { ok: true } : { ok: false, code: ERROR_CODES.mustMove };
  if (state.phase !== 'move') return { ok: false, code: ERROR_CODES.mustRoll };
  if (!Number.isInteger(action.token) || action.token < 0 || action.token >= TOKENS)
    return { ok: false, code: ERROR_CODES.badToken };
  return movableTokens(state).includes(action.token)
    ? { ok: true }
    : { ok: false, code: ERROR_CODES.cannotMove };
}

const nextTurn = (state: LudoState): Pick<LudoState, 'turn' | 'phase' | 'die' | 'sixes'> => ({
  turn: (state.turn + 1) % state.players,
  phase: 'roll',
  die: null,
  sixes: 0,
});

const progressTotal = (tokens: readonly number[]) =>
  tokens.reduce((sum, progress) => sum + Math.max(progress + 1, 0), 0);

function checkLimit(state: LudoState): LudoState {
  if (isOver(state) || state.log.length < ACTION_LIMIT) return state;
  return { ...state, limitReached: true, phase: 'roll', die: null };
}

export function play(
  state: LudoState,
  action: LudoAction,
  actor: SeatIndex,
): { state: LudoState; events: LudoEvent[] } {
  const seat = actor;
  const log = [...state.log, { seat, action }];
  if (action.type === 'roll') {
    const [value, rng] = nextInt(state.rng, 6);
    const die = value + 1;
    const sixes = die === 6 ? state.sixes + 1 : 0;
    const events: LudoEvent[] = [{ type: 'die.rolled', data: { seat, value: die } }];
    let next: LudoState = { ...state, rng, die, sixes, phase: 'move', log };
    if (sixes === 3) {
      events.push({ type: 'turn.passed', data: { seat, reason: 'three-sixes' } });
      next = { ...next, ...nextTurn(next) };
    } else if (movableTokens(next).length === 0) {
      events.push({ type: 'turn.passed', data: { seat, reason: 'no-move' } });
      next = { ...next, ...nextTurn(next) };
    }
    return { state: checkLimit(next), events };
  }
  const die = state.die ?? 0;
  const from = state.tokens[seat]?.[action.token] ?? YARD;
  const to = targetOf(from, die) ?? from;
  const tokens = state.tokens.map((own) => [...own]);
  const mine = tokens[seat];
  if (mine) mine[action.token] = to;
  const captured: { seat: number; token: number }[] = [];
  const square = squareOf(state.colors[seat] ?? 0, to);
  if (square !== null && !SAFE_SQUARES.includes(square)) {
    tokens.forEach((own, otherSeat) => {
      if (otherSeat === seat) return;
      own.forEach((progress, token) => {
        if (squareOf(state.colors[otherSeat] ?? 0, progress) === square) {
          own[token] = YARD;
          captured.push({ seat: otherSeat, token });
        }
      });
    });
  }
  const events: LudoEvent[] = [
    { type: 'token.moved', data: { seat, token: action.token, from, to, captured } },
  ];
  if (mine?.every((progress) => progress === HOME)) {
    return { state: { ...state, tokens, winner: seat, phase: 'roll', die: null, log }, events };
  }
  const again = die === 6 || captured.length > 0 || to === HOME;
  const next: LudoState = again
    ? { ...state, tokens, phase: 'roll', die: null, log }
    : { ...state, tokens, log, ...nextTurn(state) };
  return { state: checkLimit(next), events };
}

export const replayStep = (state: LudoState, seat: number, action: LudoAction): LudoState | null =>
  validate(state, action, seat).ok ? play(state, action, seat).state : null;

export function viewOf(state: LudoState, _viewer: Viewer): LudoView {
  return {
    players: state.players,
    colors: state.colors,
    tokens: state.tokens,
    turn: state.turn,
    phase: state.phase,
    die: state.die,
    sixes: state.sixes,
    movable: movableTokens(state),
    over: isOver(state),
    winner: state.winner,
  };
}

function status(state: LudoState): GameStatus {
  if (state.winner !== null) {
    const home = state.tokens.map((own) => own.filter((progress) => progress === HOME).length);
    return { phase: 'finished', result: winResult(state.winner, state.players, RESULT_KEYS.home, { home }) };
  }
  if (state.limitReached)
    return { phase: 'finished', result: scoreResult(state.tokens.map(progressTotal), RESULT_KEYS.limit) };
  return { phase: 'ongoing' };
}

export const rules: GameRules<LudoConfig, LudoState, LudoAction, LudoView, LudoEvent> = {
  setup: ({ seed, players }) => {
    const state = initialState({ players: players.length }, rngOrigin(seed));
    if (!state) throw new Error('ludo setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) => (isOver(state) ? [] : [state.turn]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions: (state, actor) => {
    if (isOver(state) || actor !== state.turn) return [];
    if (state.phase === 'roll') return [{ type: 'roll' as const }];
    return movableTokens(state).map((token) => ({ type: 'move' as const, token }));
  },
};
