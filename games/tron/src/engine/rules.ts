import {
  drawResult,
  nextInt,
  rngOrigin,
  winResult,
  type Difficulty,
  type GameEvent,
  type GamePlayer,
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
 * Light cycles for two on a 48 × 32 arena. On every tick both cycles move one cell and leave a
 * solid trail. A cycle crashes when it leaves the arena or enters any trail (including its own);
 * if both heads enter the same cell, or both crash on the same tick, the round is a draw. The first
 * player to win the majority of the configured rounds (1, 3 or 5) wins the match; after twice that
 * many rounds the match ends and is decided by round wins (a draw when equal). Rounds start after a
 * short pause. Computer cycles are steered by the engine itself (see {@link botDirection}).
 *
 * Each tick action carries the turns made since the previous tick. Local two-player games share
 * one keyboard, so on a shared device any seat may steer any human cycle. Real-time games are
 * offline only; online play would need dedicated netcode.
 */
export type TronConfig = { readonly rounds: number };
export type Dir = 'up' | 'down' | 'left' | 'right';
export type Turn = { readonly cycle: number; readonly dir: Dir };
export type TronAction = { readonly type: 'tick'; readonly turns: readonly Turn[] };

export const WIDTH = 48;
export const HEIGHT = 32;
export const ROUND_OPTIONS = [1, 3, 5] as const;
export const PAUSE_TICKS = 15;
export const TICK_MS = 70;
export const MAX_ACTIONS = 8000;
export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];
const DELTA: Readonly<Record<Dir, readonly [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
const OPPOSITE: Readonly<Record<Dir, Dir>> = { up: 'down', down: 'up', left: 'right', right: 'left' };
export const EMPTY = -1;

export interface Cycle {
  readonly head: number;
  readonly dir: Dir;
  readonly alive: boolean;
  readonly bot: Difficulty | null;
}

export interface TronState {
  readonly rounds: number;
  /** Trail owner per cell (EMPTY when free). */
  readonly grid: readonly number[];
  readonly cycles: readonly Cycle[];
  readonly wins: readonly number[];
  readonly round: number;
  /** Ticks left before the next round starts (0 while racing). */
  readonly pause: number;
  readonly lastRound: number | 'draw' | null;
  readonly over: boolean;
  readonly shared: boolean;
  readonly rng: RngState;
  readonly log: readonly LoggedAction<TronAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface TronView {
  readonly width: number;
  readonly height: number;
  readonly grid: readonly number[];
  readonly cycles: readonly {
    readonly head: number;
    readonly dir: Dir;
    readonly alive: boolean;
    readonly bot: boolean;
  }[];
  readonly wins: readonly number[];
  readonly needed: number;
  readonly round: number;
  readonly pause: number;
  readonly lastRound: number | 'draw' | null;
  readonly tickMs: number;
  readonly over: boolean;
  readonly shared: boolean;
}

export type TronEvent = GameEvent &
  (
    | { readonly type: 'round.won'; readonly data: { readonly cycle: number } }
    | { readonly type: 'round.drawn'; readonly data: { readonly round: number } }
  );

export const RESULT_KEYS = { match: 'tron.result.match', draw: 'tron.result.draw' } as const;
export const ERROR_CODES = {
  finished: 'tron.finished',
  notYours: 'tron.not-yours',
  reverse: 'tron.reverse',
} as const;

export const needed = (rounds: number): number => Math.floor(rounds / 2) + 1;
export function step(cell: number, dir: Dir): number | null {
  const [dx, dy] = DELTA[dir];
  const nx = (cell % WIDTH) + dx;
  const ny = Math.floor(cell / WIDTH) + dy;
  return nx < 0 || ny < 0 || nx >= WIDTH || ny >= HEIGHT ? null : ny * WIDTH + nx;
}

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
const START = [
  { head: (HEIGHT / 2) * WIDTH + 6, dir: 'right' as const },
  { head: (HEIGHT / 2 - 1) * WIDTH + WIDTH - 7, dir: 'left' as const },
];

function freshRound(cycles: readonly Cycle[]): { grid: number[]; cycles: Cycle[] } {
  const grid = Array.from({ length: WIDTH * HEIGHT }, () => EMPTY);
  const placed = cycles.map((cycle, index) => {
    const start = START[index] ?? START[0] ?? { head: 0, dir: 'right' as const };
    grid[start.head] = index;
    return { ...cycle, head: start.head, dir: start.dir, alive: true };
  });
  return { grid, cycles: placed };
}

export function initialState(setup: JsonValue = null, origin: RngState | null = null): TronState | null {
  if (origin === null || typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const record = setup as Readonly<Record<string, JsonValue>>;
  const rounds = record['rounds'];
  const bots = record['bots'];
  if (typeof rounds !== 'number' || !(ROUND_OPTIONS as readonly number[]).includes(rounds)) return null;
  if (!Array.isArray(bots) || bots.length !== 2 || bots[0] !== null) return null;
  const kinds: (Difficulty | null)[] = [];
  for (const bot of bots) {
    if (bot === null) kinds.push(null);
    else {
      const level = DIFFICULTIES.find((value) => value === bot);
      if (!level) return null;
      kinds.push(level);
    }
  }
  const round = freshRound(kinds.map((bot) => ({ head: 0, dir: 'right', alive: true, bot })));
  return {
    rounds,
    ...round,
    wins: [0, 0],
    round: 1,
    pause: PAUSE_TICKS,
    lastRound: null,
    over: false,
    shared: kinds.every((kind) => kind === null),
    rng: origin,
    log: [],
    setup: { rounds, bots: kinds },
    origin,
  };
}

/** Cells reachable from `start` (capped flood fill). */
function area(grid: readonly number[], start: number, blocked: number | null, cap: number): number {
  if (grid[start] !== EMPTY || start === blocked) return 0;
  const seen = new Set([start]);
  const queue = [start];
  for (let i = 0; i < queue.length && seen.size < cap; i += 1) {
    for (const dir of DIRS) {
      const next = step(queue[i] ?? 0, dir);
      if (next !== null && grid[next] === EMPTY && next !== blocked && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen.size;
}

/** Territory difference: cells strictly closer to `mine` than to `theirs` minus the reverse. */
function voronoi(grid: readonly number[], mine: number, theirs: number): number {
  const dist = (from: number) => {
    const d = new Map([[from, 0]]);
    const queue = [from];
    for (let i = 0; i < queue.length; i += 1) {
      const cell = queue[i] ?? 0;
      for (const dir of DIRS) {
        const next = step(cell, dir);
        if (next !== null && grid[next] === EMPTY && !d.has(next)) {
          d.set(next, (d.get(cell) ?? 0) + 1);
          queue.push(next);
        }
      }
    }
    return d;
  };
  const a = dist(mine);
  const b = dist(theirs);
  let score = 0;
  for (const [cell, da] of a) {
    const db = b.get(cell);
    if (db === undefined || da < db) score += 1;
  }
  for (const [cell, db] of b) {
    const da = a.get(cell);
    if (da === undefined || db < da) score -= 1;
  }
  return score;
}

const safeMoves = (grid: readonly number[], cycle: Pick<Cycle, 'head' | 'dir'>) =>
  DIRS.filter((dir) => dir !== OPPOSITE[cycle.dir]).flatMap((dir) => {
    const cell = step(cycle.head, dir);
    return cell !== null && grid[cell] === EMPTY ? [{ dir, cell }] : [];
  });

/**
 * The engine's computer driver (documented strategy):
 * - easy: rides straight until blocked, then takes a random free turn (and turns at random now and
 *   then);
 * - medium: takes the move with the most reachable room (flood fill);
 * - hard: maximises territory (cells it can reach before the opponent), room as a tie-break;
 * - expert: two-move look-ahead over the opponent's replies with the territory evaluation.
 */
export function botDirection(state: TronState, index: number, roll: number): Dir {
  const me = state.cycles[index];
  const them = state.cycles[1 - index];
  if (!me || !them) return 'up';
  const moves = safeMoves(state.grid, me);
  if (moves.length === 0) return me.dir;
  if (me.bot === 'easy') {
    const straight = moves.find((move) => move.dir === me.dir);
    if (straight && roll > 0.05) return straight.dir;
    return moves[Math.floor(roll * moves.length) % moves.length]?.dir ?? me.dir;
  }
  const room = (cell: number) => area(state.grid, cell, them.head, 400);
  if (me.bot === 'medium') {
    return [...moves].sort((a, b) => room(b.cell) - room(a.cell))[0]?.dir ?? me.dir;
  }
  const evaluate = (grid: readonly number[], mine: number, theirs: number) =>
    voronoi(grid, mine, theirs) * 4 + Math.min(area(grid, mine, theirs, 200), 200) / 50;
  let best = moves[0]?.dir ?? me.dir;
  let bestValue = -Infinity;
  for (const move of moves) {
    const grid = [...state.grid];
    grid[move.cell] = index;
    let value: number;
    if (me.bot === 'expert') {
      const replies = safeMoves(grid, them).filter((reply) => reply.cell !== move.cell);
      if (replies.length === 0) value = 10_000;
      else {
        value = Infinity;
        for (const reply of replies) {
          const after = [...grid];
          after[reply.cell] = 1 - index;
          value = Math.min(value, evaluate(after, move.cell, reply.cell));
        }
      }
    } else value = evaluate(grid, move.cell, them.head);
    if (room(move.cell) < 8) value -= 1000;
    if (value > bestValue) {
      bestValue = value;
      best = move.dir;
    }
  }
  return best;
}

export function validate(state: TronState, action: TronAction, actor: SeatIndex): Validation {
  if (state.over) return { ok: false, code: ERROR_CODES.finished };
  if (new Set(action.turns.map((turn) => turn.cycle)).size !== action.turns.length)
    return { ok: false, code: ERROR_CODES.notYours };
  for (const turn of action.turns) {
    const cycle = state.cycles[turn.cycle];
    if (!cycle || cycle.bot !== null || (turn.cycle !== actor && !state.shared))
      return { ok: false, code: ERROR_CODES.notYours };
    if (turn.dir === OPPOSITE[cycle.dir]) return { ok: false, code: ERROR_CODES.reverse };
  }
  return { ok: true };
}

export function play(
  state: TronState,
  action: TronAction,
  actor: SeatIndex,
): { state: TronState; events: TronEvent[] } {
  const log = [...state.log, { seat: actor, action }];
  const limit = log.length >= MAX_ACTIONS;
  if (state.pause > 0) {
    // Turns made during the pause set the starting direction.
    const cycles = state.cycles.map((cycle, index) => {
      const turn = action.turns.find((t) => t.cycle === index);
      return turn ? { ...cycle, dir: turn.dir } : cycle;
    });
    return { state: { ...state, cycles, pause: state.pause - 1, over: limit, log }, events: [] };
  }
  let rng = state.rng;
  const steered = state.cycles.map((cycle, index) => {
    if (cycle.bot === null)
      return { ...cycle, dir: action.turns.find((turn) => turn.cycle === index)?.dir ?? cycle.dir };
    const [roll, next] = nextInt(rng, 1000);
    rng = next;
    return { ...cycle, dir: botDirection(state, index, roll / 1000) };
  });
  const heads = steered.map((cycle) => step(cycle.head, cycle.dir));
  const crashed = heads.map(
    (head, index) =>
      head === null || state.grid[head] !== EMPTY || heads.some((other, j) => j !== index && other === head),
  );
  const grid = [...state.grid];
  const cycles = steered.map((cycle, index) => {
    const head = heads[index];
    if (crashed[index] || head === null || head === undefined) return { ...cycle, alive: false };
    grid[head] = index;
    return { ...cycle, head };
  });
  if (!crashed.some(Boolean)) return { state: { ...state, grid, cycles, rng, over: limit, log }, events: [] };
  const events: TronEvent[] = [];
  const wins = [...state.wins];
  let lastRound: number | 'draw';
  if (crashed.every(Boolean)) {
    lastRound = 'draw';
    events.push({ type: 'round.drawn', data: { round: state.round } });
  } else {
    const winner = crashed[0] ? 1 : 0;
    wins[winner] = (wins[winner] ?? 0) + 1;
    lastRound = winner;
    events.push({ type: 'round.won', data: { cycle: winner } });
  }
  const over =
    wins.some((value) => value >= needed(state.rounds)) || state.round >= state.rounds * 2 || limit;
  if (over) return { state: { ...state, grid, cycles, wins, rng, lastRound, over: true, log }, events };
  return {
    state: {
      ...state,
      ...freshRound(cycles),
      wins,
      round: state.round + 1,
      pause: PAUSE_TICKS,
      lastRound,
      rng,
      log,
    },
    events,
  };
}

export const replayStep = (state: TronState, seat: number, action: TronAction): TronState | null =>
  validate(state, action, seat).ok ? play(state, action, seat).state : null;

export function viewOf(state: TronState, _viewer: Viewer): TronView {
  return {
    width: WIDTH,
    height: HEIGHT,
    grid: state.grid,
    cycles: state.cycles.map((cycle) => ({
      head: cycle.head,
      dir: cycle.dir,
      alive: cycle.alive,
      bot: cycle.bot !== null,
    })),
    wins: state.wins,
    needed: needed(state.rounds),
    round: state.round,
    pause: state.pause,
    lastRound: state.lastRound,
    tickMs: TICK_MS,
    over: state.over,
    shared: state.shared,
  };
}

function status(state: TronState): GameStatus {
  if (!state.over) return { phase: 'ongoing' };
  const [a, b] = [state.wins[0] ?? 0, state.wins[1] ?? 0];
  if (a === b) return { phase: 'finished', result: drawResult(2, RESULT_KEYS.draw, { wins: [a, b] }) };
  return { phase: 'finished', result: winResult(a > b ? 0 : 1, 2, RESULT_KEYS.match, { wins: [a, b] }) };
}

export function legalActions(state: TronState, actor: SeatIndex): TronAction[] {
  if (state.over) return [];
  const cycle = state.cycles[actor];
  const turns: TronAction[] =
    cycle && cycle.bot === null
      ? DIRS.filter((dir) => dir !== OPPOSITE[cycle.dir] && dir !== cycle.dir).map((dir) => ({
          type: 'tick',
          turns: [{ cycle: actor, dir }],
        }))
      : [];
  return [{ type: 'tick', turns: [] }, ...turns];
}

export const opposite = (dir: Dir): Dir => OPPOSITE[dir];

export const setupFor = (rounds: number, players: readonly GamePlayer[]): JsonValue => ({
  rounds,
  bots: players.map((player) => (player.kind === 'ai' ? (player.aiDifficulty ?? 'medium') : null)),
});

export const rules: GameRules<TronConfig, TronState, TronAction, TronView, TronEvent> = {
  setup: ({ seed, config, players }) => {
    const state = initialState(setupFor(config.rounds, players), rngOrigin(seed));
    if (!state) throw new Error('tron setup failed');
    return { state, events: [] };
  },
  activeSeats: (state) =>
    state.over ? [] : state.cycles.flatMap((cycle, seat) => (cycle.bot === null ? [seat] : [])),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions,
};
