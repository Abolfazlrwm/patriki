import {
  drawResult,
  nextInt,
  rngOrigin,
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
 * Backgammon (single game, no doubling cube). The board has 24 points, indexed 0–23. Seat 0 (light)
 * moves from point 23 towards point 0 and bears off below it; its home board is 0–5. Seat 1 (dark)
 * moves from point 0 towards point 23; its home board is 18–23. Each player starts with 15 checkers
 * in the standard position.
 *
 * Dice come from the session RNG (never visible to clients ahead of time). The opening roll is one
 * die each, re-rolled on ties; the higher die moves first using both numbers. Doubles give four
 * moves. A checker may land on an empty point, an own point or an opponent blot (which is hit and
 * sent to the bar), never on a point held by two or more opposing checkers. Checkers on the bar must
 * re-enter first. Bearing off is allowed once all 15 checkers are in the home board; a higher die
 * may bear off from the highest occupied point. A player must use as many dice as possible and, if
 * only one of two different dice can be used, the larger one. Each action moves one checker; the
 * turn passes automatically when the dice are used up or no move is possible.
 *
 * Winning scores 1 (single), 2 (gammon: the loser has borne off nothing) or 3 (backgammon: also has
 * a checker on the bar or in the winner's home board).
 *
 * House rule (documented in the rules text): backgammon has no natural move bound, so a game that
 * reaches MOVE_LIMIT checker moves ends there and the lower pip count wins (equal counts draw).
 * This keeps every session finite and every action log restorable.
 */
export type Seat = 0 | 1;
export type From = number | 'bar';
export type To = number | 'off';
export type BackgammonConfig = Readonly<Record<string, never>>;
export type BackgammonAction = { readonly type: 'move'; readonly from: From; readonly die: number };

export interface Position {
  /** Signed checker counts: positive for seat 0, negative for seat 1. */
  readonly points: readonly number[];
  readonly bar: readonly [number, number];
  readonly off: readonly [number, number];
}

export interface Step {
  readonly from: From;
  readonly to: To;
  readonly die: number;
}

export interface BackgammonState extends Position {
  readonly turn: Seat;
  /** Dice still to be used this turn. */
  readonly dice: readonly number[];
  /** The roll of the current turn, for display. */
  readonly rolled: readonly [number, number];
  readonly rng: RngState;
  readonly winner: Seat | null;
  /** True when the game ended at the move limit (the winner, if any, has the lower pip count). */
  readonly limitReached: boolean;
  readonly log: readonly LoggedAction<BackgammonAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface BackgammonView extends Position {
  readonly turn: Seat;
  readonly dice: readonly number[];
  readonly rolled: readonly [number, number];
  readonly pips: readonly [number, number];
  /** Legal single moves for the player to move (empty when the game is over). */
  readonly legal: readonly Step[];
  readonly over: boolean;
  readonly winner: Seat | null;
  readonly stake: number;
}

export type BackgammonEvent = GameEvent &
  (
    | {
        readonly type: 'checker.moved';
        readonly data: {
          readonly seat: Seat;
          readonly from: From;
          readonly to: To;
          readonly die: number;
          readonly hit: boolean;
        };
      }
    | {
        readonly type: 'dice.rolled';
        readonly data: { readonly seat: Seat; readonly dice: readonly [number, number] };
      }
    | {
        readonly type: 'turn.skipped';
        readonly data: { readonly seat: Seat; readonly dice: readonly [number, number] };
      }
  );

export const CHECKERS = 15;
export const MOVE_LIMIT = 1500;
export const RESULT_KEYS = {
  single: 'backgammon.result.single',
  gammon: 'backgammon.result.gammon',
  backgammon: 'backgammon.result.backgammon',
  limit: 'backgammon.result.limit',
  limitDraw: 'backgammon.result.limit-draw',
} as const;
export const ERROR_CODES = {
  finished: 'backgammon.finished',
  notYourTurn: 'backgammon.not-your-turn',
  noDie: 'backgammon.no-die',
  mustEnter: 'backgammon.must-enter',
  illegal: 'backgammon.illegal-move',
  mustUseDice: 'backgammon.must-use-dice',
} as const;

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
const sign = (seat: Seat) => (seat === 0 ? 1 : -1);
/** Checkers of `seat` on point `index`. */
export const countOn = (points: readonly number[], seat: Seat, index: number): number => {
  const value = (points[index] ?? 0) * sign(seat);
  return value > 0 ? value : 0;
};
const homeRange = (seat: Seat): readonly [number, number] => (seat === 0 ? [0, 5] : [18, 23]);
const inHome = (seat: Seat, index: number) => {
  const [low, high] = homeRange(seat);
  return index >= low && index <= high;
};

export function startPosition(): Position {
  const points = Array.from({ length: 24 }, () => 0);
  points[23] = 2;
  points[12] = 5;
  points[7] = 3;
  points[5] = 5;
  points[0] = -2;
  points[11] = -5;
  points[16] = -3;
  points[18] = -5;
  return { points, bar: [0, 0], off: [0, 0] };
}

/** Pip count: the total distance the seat's checkers still have to travel. */
export function pipCount(position: Position, seat: Seat): number {
  let total = position.bar[seat] * 25;
  for (let index = 0; index < 24; index += 1)
    total += countOn(position.points, seat, index) * (seat === 0 ? index + 1 : 24 - index);
  return total;
}

const allHome = (position: Position, seat: Seat) => {
  if (position.bar[seat] > 0) return false;
  for (let index = 0; index < 24; index += 1)
    if (!inHome(seat, index) && countOn(position.points, seat, index) > 0) return false;
  return true;
};

/** Where a checker of `seat` lands, ignoring blocking; `'off'` when it leaves the board. */
function destination(position: Position, seat: Seat, from: From, die: number): To | null {
  if (from === 'bar') return seat === 0 ? 24 - die : die - 1;
  const target = seat === 0 ? from - die : from + die;
  if (target >= 0 && target <= 23) return target;
  if (!allHome(position, seat)) return null;
  const distance = seat === 0 ? from + 1 : 24 - from;
  if (die === distance) return 'off';
  // A higher die bears off only from the farthest occupied point.
  for (let index = 0; index < 24; index += 1) {
    if (!inHome(seat, index) || countOn(position.points, seat, index) === 0) continue;
    const farther = seat === 0 ? index > from : index < from;
    if (farther) return null;
  }
  return 'off';
}

/** Physically possible single moves for one die (ignores the use-all-dice rule). */
export function singleMoves(position: Position, seat: Seat, die: number): Step[] {
  const sources: From[] =
    position.bar[seat] > 0
      ? ['bar']
      : Array.from({ length: 24 }, (_, index) => index).filter(
          (index) => countOn(position.points, seat, index) > 0,
        );
  const steps: Step[] = [];
  for (const from of sources) {
    const to = destination(position, seat, from, die);
    if (to === null) continue;
    if (to !== 'off' && countOn(position.points, other(seat), to) >= 2) continue;
    steps.push({ from, to, die });
  }
  return steps;
}

export function applyStep(position: Position, seat: Seat, step: Step): { position: Position; hit: boolean } {
  const points = [...position.points];
  const bar: [number, number] = [position.bar[0], position.bar[1]];
  const off: [number, number] = [position.off[0], position.off[1]];
  const s = sign(seat);
  if (step.from === 'bar') bar[seat] -= 1;
  else points[step.from] = (points[step.from] ?? 0) - s;
  let hit = false;
  if (step.to === 'off') off[seat] += 1;
  else {
    if (countOn(points, other(seat), step.to) === 1) {
      hit = true;
      points[step.to] = 0;
      bar[other(seat)] += 1;
    }
    points[step.to] = (points[step.to] ?? 0) + s;
  }
  return { position: { points, bar, off }, hit };
}

const positionKey = (position: Position) =>
  `${position.points.join(',')}|${position.bar.join(',')}|${position.off.join(',')}`;
const removeDie = (dice: readonly number[], die: number) => {
  const index = dice.indexOf(die);
  return index < 0 ? dice : [...dice.slice(0, index), ...dice.slice(index + 1)];
};

/** A reachable end-of-turn position with the first steps that lead to it and one full path. */
export interface TurnOutcome {
  readonly position: Position;
  readonly path: readonly Step[];
  readonly firstSteps: readonly Step[];
}

/**
 * Every distinct position reachable this turn while obeying the use-as-many-dice-as-possible and
 * larger-die rules, explored breadth-first with de-duplication by position and remaining dice.
 */
export function turnOutcomes(position: Position, seat: Seat, dice: readonly number[]): TurnOutcome[] {
  type Node = {
    position: Position;
    dice: readonly number[];
    path: readonly Step[];
    firstSteps: Map<string, Step>;
  };
  const stepKey = (step: Step) => `${step.from}:${step.die}`;
  let layer: Node[] = [{ position, dice, path: [], firstSteps: new Map() }];
  let deepest: Node[] = layer;
  let depth = 0;
  while (layer.length > 0) {
    const next = new Map<string, Node>();
    for (const node of layer) {
      for (const die of new Set(node.dice)) {
        for (const step of singleMoves(node.position, seat, die)) {
          const moved = applyStep(node.position, seat, step).position;
          const rest = removeDie(node.dice, die);
          const key = `${positionKey(moved)}#${[...rest].sort().join('')}`;
          const firsts = depth === 0 ? new Map([[stepKey(step), step]]) : node.firstSteps;
          const existing = next.get(key);
          if (existing) for (const [k, v] of firsts) existing.firstSteps.set(k, v);
          else
            next.set(key, {
              position: moved,
              dice: rest,
              path: [...node.path, step],
              firstSteps: new Map(firsts),
            });
        }
      }
    }
    if (next.size === 0) break;
    layer = [...next.values()];
    deepest = layer;
    depth += 1;
  }
  if (depth === 0) return [];
  let finals = deepest;
  // Only one of two different dice can be used: the larger one must be used if possible.
  if (depth === 1 && dice.length === 2 && dice[0] !== dice[1]) {
    const larger = Math.max(...dice);
    const withLarger = finals.filter((node) => node.path[0]?.die === larger);
    if (withLarger.length > 0) finals = withLarger;
  }
  // Merge nodes that differ only by unused dice (they cannot exist at max depth, kept for safety).
  const merged = new Map<string, TurnOutcome & { firstMap: Map<string, Step> }>();
  for (const node of finals) {
    const key = positionKey(node.position);
    const existing = merged.get(key);
    if (existing) for (const [k, v] of node.firstSteps) existing.firstMap.set(k, v);
    else
      merged.set(key, {
        position: node.position,
        path: node.path,
        firstSteps: [],
        firstMap: new Map(node.firstSteps),
      });
  }
  return [...merged.values()].map(({ position: p, path, firstMap }) => ({
    position: p,
    path,
    firstSteps: [...firstMap.values()],
  }));
}

// States are immutable, so the (comparatively expensive) legal-move enumeration is cached per state.
const legalCache = new WeakMap<BackgammonState, readonly Step[]>();

export const isOver = (state: BackgammonState): boolean => state.winner !== null || state.limitReached;

/** Legal single moves for the player to move now. */
export function legalSteps(state: BackgammonState): readonly Step[] {
  if (isOver(state) || state.dice.length === 0) return [];
  const cached = legalCache.get(state);
  if (cached) return cached;
  const unique = new Map<string, Step>();
  for (const outcome of turnOutcomes(state, state.turn, state.dice))
    for (const step of outcome.firstSteps) unique.set(`${step.from}:${step.die}`, step);
  const steps = [...unique.values()].sort(
    (a, b) => (a.from === 'bar' ? -1 : b.from === 'bar' ? 1 : a.from - b.from) || a.die - b.die,
  );
  legalCache.set(state, steps);
  return steps;
}

function roll(rng: RngState): { dice: [number, number]; rng: RngState } {
  const [a, afterA] = nextInt(rng, 6);
  const [b, afterB] = nextInt(afterA, 6);
  return { dice: [a + 1, b + 1], rng: afterB };
}
const diceFor = ([a, b]: readonly [number, number]): number[] => (a === b ? [a, a, a, a] : [a, b]);

/** Passes the turn, skipping (with an event) any player who cannot move at all. */
function startTurn(state: BackgammonState, seat: Seat, events: BackgammonEvent[]): BackgammonState {
  let current = state;
  let mover = seat;
  for (let guard = 0; guard < 64; guard += 1) {
    const rolled = roll(current.rng);
    current = { ...current, turn: mover, rolled: rolled.dice, dice: diceFor(rolled.dice), rng: rolled.rng };
    events.push({ type: 'dice.rolled', data: { seat: mover, dice: rolled.dice } });
    if (legalSteps(current).length > 0) return current;
    events.push({ type: 'turn.skipped', data: { seat: mover, dice: rolled.dice } });
    mover = other(mover);
  }
  return current;
}

export function initialState(
  setup: JsonValue = null,
  origin: RngState | null = null,
): BackgammonState | null {
  if (setup !== null || origin === null) return null;
  let rng = origin;
  let opening: [number, number] = [1, 1];
  for (let guard = 0; guard < 64 && opening[0] === opening[1]; guard += 1) {
    const [a, afterA] = nextInt(rng, 6);
    const [b, afterB] = nextInt(afterA, 6);
    opening = [a + 1, b + 1];
    rng = afterB;
  }
  if (opening[0] === opening[1]) opening = [2, 1];
  const turn: Seat = opening[0] > opening[1] ? 0 : 1;
  return {
    ...startPosition(),
    turn,
    dice: [...opening],
    rolled: opening,
    rng,
    winner: null,
    limitReached: false,
    log: [],
    setup: null,
    origin,
  };
}

export function validate(state: BackgammonState, action: BackgammonAction, actor: SeatIndex): Validation {
  if (isOver(state)) return { ok: false, code: ERROR_CODES.finished };
  if (actor !== state.turn) return { ok: false, code: ERROR_CODES.notYourTurn };
  if (!state.dice.includes(action.die)) return { ok: false, code: ERROR_CODES.noDie };
  if (state.bar[state.turn] > 0 && action.from !== 'bar') return { ok: false, code: ERROR_CODES.mustEnter };
  const physical = singleMoves(state, state.turn, action.die).some((step) => step.from === action.from);
  if (!physical) return { ok: false, code: ERROR_CODES.illegal };
  const legal = legalSteps(state).some((step) => step.from === action.from && step.die === action.die);
  return legal ? { ok: true } : { ok: false, code: ERROR_CODES.mustUseDice };
}

export function play(
  state: BackgammonState,
  action: BackgammonAction,
  actor: SeatIndex,
): { state: BackgammonState; events: BackgammonEvent[] } {
  const seat: Seat = actor === 1 ? 1 : 0;
  const step = singleMoves(state, seat, action.die).find((candidate) => candidate.from === action.from) ?? {
    from: action.from,
    to: 'off',
    die: action.die,
  };
  const moved = applyStep(state, seat, step);
  const log = [...state.log, { seat, action }];
  const events: BackgammonEvent[] = [
    { type: 'checker.moved', data: { seat, from: step.from, to: step.to, die: step.die, hit: moved.hit } },
  ];
  let next: BackgammonState = { ...state, ...moved.position, dice: removeDie(state.dice, action.die), log };
  if (next.off[seat] === CHECKERS) return { state: { ...next, winner: seat, dice: [] }, events };
  if (log.length >= MOVE_LIMIT) {
    const [light, dark] = [pipCount(next, 0), pipCount(next, 1)];
    const winner: Seat | null = light === dark ? null : light < dark ? 0 : 1;
    return { state: { ...next, winner, limitReached: true, dice: [] }, events };
  }
  if (next.dice.length === 0 || legalSteps(next).length === 0)
    next = startTurn({ ...next, dice: [] }, other(seat), events);
  return { state: next, events };
}

export const replayStep = (
  state: BackgammonState,
  seat: number,
  action: BackgammonAction,
): BackgammonState | null => (validate(state, action, seat).ok ? play(state, action, seat).state : null);

/** 1 single, 2 gammon, 3 backgammon (0 while running or drawn; 1 for a move-limit win). */
export function pointsWon(
  state: Position & { readonly winner: Seat | null; readonly limitReached?: boolean },
): number {
  if (state.winner === null) return 0;
  if (state.limitReached) return 1;
  const loser = other(state.winner);
  if (state.off[loser] > 0) return 1;
  if (state.bar[loser] > 0) return 3;
  for (let index = 0; index < 24; index += 1)
    if (inHome(state.winner, index) && countOn(state.points, loser, index) > 0) return 3;
  return 2;
}

export function viewOf(state: BackgammonState, _viewer: Viewer): BackgammonView {
  return {
    points: state.points,
    bar: state.bar,
    off: state.off,
    turn: state.turn,
    dice: state.dice,
    rolled: state.rolled,
    pips: [pipCount(state, 0), pipCount(state, 1)],
    legal: legalSteps(state),
    over: isOver(state),
    winner: state.winner,
    stake: pointsWon(state),
  };
}

function status(state: BackgammonState): GameStatus {
  if (state.limitReached) {
    const stats = { pips: [pipCount(state, 0), pipCount(state, 1)] };
    if (state.winner === null)
      return { phase: 'finished', result: drawResult(2, RESULT_KEYS.limitDraw, stats) };
    return {
      phase: 'finished',
      result: winResult(state.winner, 2, RESULT_KEYS.limit, { ...stats, points: 1 }),
    };
  }
  if (state.winner === null) return { phase: 'ongoing' };
  const points = pointsWon(state);
  const key = points === 3 ? RESULT_KEYS.backgammon : points === 2 ? RESULT_KEYS.gammon : RESULT_KEYS.single;
  return { phase: 'finished', result: winResult(state.winner, 2, key, { points }) };
}

export const rules: GameRules<
  BackgammonConfig,
  BackgammonState,
  BackgammonAction,
  BackgammonView,
  BackgammonEvent
> = {
  setup: ({ seed }) => {
    const state = initialState(null, rngOrigin(seed));
    if (!state) throw new Error('backgammon setup failed');
    return { state, events: [{ type: 'dice.rolled', data: { seat: state.turn, dice: state.rolled } }] };
  },
  activeSeats: (state) => (isOver(state) ? [] : [state.turn]),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions: (state, actor) =>
    actor === state.turn
      ? legalSteps(state).map((step) => ({ type: 'move' as const, from: step.from, die: step.die }))
      : [],
};
