import {
  drawResult,
  nextInt,
  rngOrigin,
  soloResult,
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
 * Snake on a 20 × 20 board. Time advances in ticks: on every tick each snake moves one cell in its
 * direction; a snake that reaches an apple grows by one cell and scores 10 points, and a new apple
 * appears on a random free cell. Running into a wall or any snake's body ends that snake's game
 * (two heads meeting on the same cell both crash). The game speeds up as apples are eaten.
 * Alone, the game ends when the snake crashes; eating 20 apples counts as a win. With two snakes
 * the game ends when one crashes: the survivor wins, and if both crash on the same tick the higher
 * score wins (equal scores draw). Computer snakes are steered by the engine itself (see
 * {@link botDirection}). After 5,000 ticks the game ends and is decided by score.
 *
 * Each tick action carries the turns made since the previous tick. Local two-player games share
 * one keyboard, so on a shared device any seat may send a turn for any human snake. Real-time games are offline only; online play would need dedicated netcode.
 */
export type SnakeConfig = Readonly<Record<string, never>>;
export type Dir = 'up' | 'down' | 'left' | 'right';
export type Turn = { readonly snake: number; readonly dir: Dir };
/** One tick of game time, carrying the turns players made since the previous tick. */
export type SnakeAction = { readonly type: 'tick'; readonly turns: readonly Turn[] };

export const SIZE = 20;
export const MAX_TICKS = 5000;
export const MAX_ACTIONS = MAX_TICKS;
export const WIN_APPLES = 20;
export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];
const DELTA: Readonly<Record<Dir, readonly [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
const OPPOSITE: Readonly<Record<Dir, Dir>> = { up: 'down', down: 'up', left: 'right', right: 'left' };

export interface Snake {
  /** Cells (y × SIZE + x), head first. */
  readonly body: readonly number[];
  readonly dir: Dir;
  readonly alive: boolean;
  readonly apples: number;
  /** Computer difficulty, or null for a human snake. */
  readonly bot: Difficulty | null;
}

export interface SnakeState {
  readonly snakes: readonly Snake[];
  readonly apples: readonly number[];
  readonly ticks: number;
  readonly over: boolean;
  /** All seats are humans on one device (any seat may steer any human snake). */
  readonly shared: boolean;
  readonly rng: RngState;
  readonly log: readonly LoggedAction<SnakeAction>[];
  readonly setup: JsonValue;
  readonly origin: RngState | null;
}

export interface SnakeView {
  readonly size: number;
  readonly snakes: readonly {
    readonly body: readonly number[];
    readonly dir: Dir;
    readonly alive: boolean;
    readonly score: number;
    readonly bot: boolean;
  }[];
  readonly apples: readonly number[];
  readonly ticks: number;
  /** Suggested milliseconds between ticks (the game speeds up). */
  readonly tickMs: number;
  readonly over: boolean;
  readonly shared: boolean;
}

export type SnakeEvent = GameEvent &
  (
    | { readonly type: 'apple.eaten'; readonly data: { readonly snake: number; readonly score: number } }
    | { readonly type: 'snake.crashed'; readonly data: { readonly snake: number } }
  );

export const RESULT_KEYS = {
  crashed: 'snake.result.crashed',
  goal: 'snake.result.goal',
  survivor: 'snake.result.survivor',
  score: 'snake.result.score',
} as const;
export const ERROR_CODES = {
  finished: 'snake.finished',
  notYours: 'snake.not-yours',
  reverse: 'snake.reverse',
} as const;

const x = (cell: number) => cell % SIZE;
const y = (cell: number) => Math.floor(cell / SIZE);
export function step(cell: number, dir: Dir): number | null {
  const [dx, dy] = DELTA[dir];
  const nx = x(cell) + dx;
  const ny = y(cell) + dy;
  return nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE ? null : ny * SIZE + nx;
}

export const scoreOf = (snake: Pick<Snake, 'apples'>): number => snake.apples * 10;
export const tickMs = (state: Pick<SnakeState, 'snakes'>): number =>
  Math.max(60, 140 - 4 * state.snakes.reduce((sum, snake) => sum + snake.apples, 0));

function placeApple(
  state: Pick<SnakeState, 'snakes' | 'apples'>,
  rng: RngState,
): readonly [number | null, RngState] {
  const taken = new Set([...state.snakes.flatMap((snake) => snake.body), ...state.apples]);
  const free = Array.from({ length: SIZE * SIZE }, (_, cell) => cell).filter((cell) => !taken.has(cell));
  if (free.length === 0) return [null, rng];
  const [pick, next] = nextInt(rng, free.length);
  return [free[pick] ?? null, next];
}

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard', 'expert'];

export function initialState(setup: JsonValue = null, origin: RngState | null = null): SnakeState | null {
  if (origin === null || typeof setup !== 'object' || setup === null || Array.isArray(setup)) return null;
  const bots = (setup as Readonly<Record<string, JsonValue>>)['bots'];
  if (!Array.isArray(bots) || bots.length < 1 || bots.length > 2) return null;
  const kinds: (Difficulty | null)[] = [];
  for (const bot of bots) {
    if (bot === null) kinds.push(null);
    else if (typeof bot === 'string' && (DIFFICULTIES as readonly string[]).includes(bot)) {
      kinds.push(DIFFICULTIES.find((level) => level === bot) ?? 'medium');
    } else return null;
  }
  if (kinds[0] !== null) return null;
  const row = SIZE / 2;
  const snakes: Snake[] = kinds.map((bot, seat) =>
    seat === 0
      ? { body: [row * SIZE + 4, row * SIZE + 3, row * SIZE + 2], dir: 'right', alive: true, apples: 0, bot }
      : {
          body: [(row - 3) * SIZE + 15, (row - 3) * SIZE + 16, (row - 3) * SIZE + 17],
          dir: 'left',
          alive: true,
          apples: 0,
          bot,
        },
  );
  let rng = origin;
  const apples: number[] = [];
  for (let i = 0; i < snakes.length; i += 1) {
    const [apple, next] = placeApple({ snakes, apples }, rng);
    rng = next;
    if (apple !== null) apples.push(apple);
  }
  const shared = snakes.length > 1 && kinds.every((kind) => kind === null);
  return { snakes, apples, ticks: 0, over: false, shared, rng, log: [], setup: { bots: kinds }, origin };
}

/** Cells blocked for the next tick (bodies without tails that will move away). */
function blocked(state: Pick<SnakeState, 'snakes' | 'apples'>): Set<number> {
  const cells = new Set<number>();
  for (const snake of state.snakes) {
    if (!snake.alive) continue;
    snake.body.forEach((cell, index) => {
      if (index < snake.body.length - 1) cells.add(cell);
    });
  }
  return cells;
}

/** Free cells reachable from `start` (flood fill, capped). */
function space(start: number, walls: Set<number>, cap: number): number {
  const seen = new Set([start]);
  const queue = [start];
  for (let i = 0; i < queue.length && seen.size < cap; i += 1) {
    for (const dir of DIRS) {
      const next = step(queue[i] ?? 0, dir);
      if (next !== null && !walls.has(next) && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen.size;
}

/** Breadth-first distance map from `start` over free cells. */
function distances(start: number, walls: Set<number>): Map<number, number> {
  const dist = new Map([[start, 0]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i += 1) {
    const cell = queue[i] ?? 0;
    for (const dir of DIRS) {
      const next = step(cell, dir);
      if (next !== null && !walls.has(next) && !dist.has(next)) {
        dist.set(next, (dist.get(cell) ?? 0) + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

/**
 * The engine's computer driver (documented strategy):
 * - easy: heads for the nearest apple greedily, and one move in four is a random safe turn;
 * - medium: follows the shortest path to an apple (breadth-first search), otherwise the safe move
 *   with the most room;
 * - hard: as medium but refuses moves that lead into a space smaller than its own body;
 * - expert: as hard, also avoids cells next to the opponent's head and prefers apples it can reach
 *   before the opponent.
 */
export function botDirection(state: SnakeState, index: number, roll: number): Dir {
  const me = state.snakes[index];
  if (!me) return 'up';
  const head = me.body[0] ?? 0;
  const walls = blocked(state);
  const opponent = state.snakes.find((snake, i) => i !== index && snake.alive);
  const danger = new Set<number>();
  if (opponent && me.bot === 'expert') {
    for (const dir of DIRS) {
      const cell = step(opponent.body[0] ?? 0, dir);
      if (cell !== null) danger.add(cell);
    }
  }
  const options = DIRS.filter((dir) => dir !== OPPOSITE[me.dir])
    .map((dir) => ({ dir, cell: step(head, dir) }))
    .filter(
      (option): option is { dir: Dir; cell: number } => option.cell !== null && !walls.has(option.cell),
    );
  if (options.length === 0) return me.dir;
  const room = (cell: number) => space(cell, new Set([...walls, head]), me.body.length + 2);
  if (me.bot === 'easy') {
    if (roll < 0.25) return options[Math.floor(roll * 4 * options.length)]?.dir ?? options[0]?.dir ?? me.dir;
    const target = state.apples[0] ?? head;
    const near = [...options].sort(
      (a, b) =>
        Math.abs(x(a.cell) - x(target)) +
        Math.abs(y(a.cell) - y(target)) -
        (Math.abs(x(b.cell) - x(target)) + Math.abs(y(b.cell) - y(target))),
    );
    return near[0]?.dir ?? me.dir;
  }
  const careful = me.bot === 'hard' || me.bot === 'expert';
  let safe = careful ? options.filter((option) => room(option.cell) > me.body.length) : options;
  if (safe.length === 0) safe = options;
  if (danger.size > 0) {
    const calm = safe.filter((option) => !danger.has(option.cell));
    if (calm.length > 0) safe = calm;
  }
  const theirs = opponent && me.bot === 'expert' ? distances(opponent.body[0] ?? 0, walls) : null;
  let best: { dir: Dir; score: number } | null = null;
  for (const option of safe) {
    const dist = distances(option.cell, new Set([...walls, head]));
    let score = -room(option.cell) / 100;
    let bestApple = Infinity;
    for (const apple of state.apples) {
      const d = dist.get(apple);
      if (d === undefined) continue;
      const contested = theirs && (theirs.get(apple) ?? Infinity) < d + 1;
      bestApple = Math.min(bestApple, d + (contested ? 15 : 0));
    }
    score += Number.isFinite(bestApple) ? bestApple : 50;
    if (!best || score < best.score) best = { dir: option.dir, score };
  }
  return best?.dir ?? me.dir;
}

export const isOver = (state: SnakeState): boolean => state.over;

export function validate(state: SnakeState, action: SnakeAction, actor: SeatIndex): Validation {
  if (state.over) return { ok: false, code: ERROR_CODES.finished };
  if (new Set(action.turns.map((turn) => turn.snake)).size !== action.turns.length)
    return { ok: false, code: ERROR_CODES.notYours };
  for (const turn of action.turns) {
    const snake = state.snakes[turn.snake];
    if (!snake || snake.bot !== null || !snake.alive || (turn.snake !== actor && !state.shared))
      return { ok: false, code: ERROR_CODES.notYours };
    if (turn.dir === OPPOSITE[snake.dir]) return { ok: false, code: ERROR_CODES.reverse };
  }
  return { ok: true };
}

export function play(
  state: SnakeState,
  action: SnakeAction,
  actor: SeatIndex,
): { state: SnakeState; events: SnakeEvent[] } {
  const log = [...state.log, { seat: actor, action }];
  let rng = state.rng;
  const steered = state.snakes.map((snake, index) => {
    if (!snake.alive) return snake;
    if (snake.bot === null)
      return { ...snake, dir: action.turns.find((turn) => turn.snake === index)?.dir ?? snake.dir };
    const [roll, next] = nextInt(rng, 1000);
    rng = next;
    return { ...snake, dir: botDirection(state, index, roll / 1000) };
  });
  const heads = steered.map((snake) => (snake.alive ? step(snake.body[0] ?? 0, snake.dir) : null));
  const eats = heads.map((head) => head !== null && state.apples.includes(head));
  // Bodies after this tick (tails stay when eating).
  const moved = steered.map((snake, index) => {
    const head = heads[index];
    if (!snake.alive || head === null || head === undefined) return snake.body;
    return [head, ...(eats[index] ? snake.body : snake.body.slice(0, -1))];
  });
  const events: SnakeEvent[] = [];
  const crashed = steered.map((snake, index) => {
    if (!snake.alive) return false;
    const head = heads[index];
    if (head === null || head === undefined) return true;
    if (heads.some((other, j) => j !== index && steered[j]?.alive && other === head)) return true;
    return moved.some((body, j) => (j === index ? body.slice(1) : body).includes(head));
  });
  let apples = state.apples.filter((apple) => !heads.includes(apple));
  const snakes = steered.map((snake, index) => {
    if (!snake.alive) return snake;
    if (crashed[index]) {
      events.push({ type: 'snake.crashed', data: { snake: index } });
      return { ...snake, alive: false };
    }
    const apples = snake.apples + (eats[index] ? 1 : 0);
    if (eats[index]) events.push({ type: 'apple.eaten', data: { snake: index, score: apples * 10 } });
    return { ...snake, body: moved[index] ?? snake.body, apples };
  });
  while (apples.length < state.apples.length) {
    const [apple, next] = placeApple({ snakes, apples }, rng);
    rng = next;
    if (apple === null) break;
    apples = [...apples, apple];
  }
  const ticks = state.ticks + 1;
  const over = snakes.some((snake) => !snake.alive) || ticks >= MAX_TICKS || log.length >= MAX_ACTIONS;
  return { state: { ...state, snakes, apples, rng, ticks, over, log }, events };
}

export const replayStep = (state: SnakeState, seat: number, action: SnakeAction): SnakeState | null =>
  validate(state, action, seat).ok ? play(state, action, seat).state : null;

export function viewOf(state: SnakeState, _viewer: Viewer): SnakeView {
  return {
    size: SIZE,
    snakes: state.snakes.map((snake) => ({
      body: snake.body,
      dir: snake.dir,
      alive: snake.alive,
      score: scoreOf(snake),
      bot: snake.bot !== null,
    })),
    apples: state.apples,
    ticks: state.ticks,
    tickMs: tickMs(state),
    over: state.over,
    shared: state.shared,
  };
}

function status(state: SnakeState): GameStatus {
  if (!state.over) return { phase: 'ongoing' };
  const scores = state.snakes.map(scoreOf);
  if (state.snakes.length === 1) {
    const apples = state.snakes[0]?.apples ?? 0;
    const won = apples >= WIN_APPLES;
    return {
      phase: 'finished',
      result: soloResult(won, won ? RESULT_KEYS.goal : RESULT_KEYS.crashed, {
        score: scores[0] ?? 0,
        stats: { apples },
      }),
    };
  }
  const alive = state.snakes.map((snake) => snake.alive);
  if (alive[0] !== alive[1]) {
    return { phase: 'finished', result: winResult(alive[0] ? 0 : 1, 2, RESULT_KEYS.survivor, { scores }) };
  }
  const [a, b] = [scores[0] ?? 0, scores[1] ?? 0];
  if (a === b) return { phase: 'finished', result: drawResult(2, RESULT_KEYS.score, { scores }) };
  return { phase: 'finished', result: winResult(a > b ? 0 : 1, 2, RESULT_KEYS.score, { scores }) };
}

const humanSeats = (state: SnakeState) =>
  state.snakes.flatMap((snake, seat) => (snake.bot === null ? [seat] : []));

export function legalActions(state: SnakeState, actor: SeatIndex): SnakeAction[] {
  if (state.over) return [];
  const snake = state.snakes[actor];
  const turns: SnakeAction[] =
    snake && snake.bot === null && snake.alive
      ? DIRS.filter((dir) => dir !== OPPOSITE[snake.dir] && dir !== snake.dir).map((dir) => ({
          type: 'tick',
          turns: [{ snake: actor, dir }],
        }))
      : [];
  return [{ type: 'tick', turns: [] }, ...turns];
}

/** The direction opposite `dir` (a snake cannot reverse onto itself). */
export const opposite = (dir: Dir): Dir => OPPOSITE[dir];

/** Setup from the seated players: computer seats become engine-driven snakes. */
export const setupFor = (players: readonly GamePlayer[]): JsonValue => ({
  bots: players.map((player) => (player.kind === 'ai' ? (player.aiDifficulty ?? 'medium') : null)),
});

export const rules: GameRules<SnakeConfig, SnakeState, SnakeAction, SnakeView, SnakeEvent> = {
  setup: ({ seed, players }) => {
    const state = initialState(setupFor(players), rngOrigin(seed));
    if (!state) throw new Error('snake setup failed');
    return { state, events: [] };
  },
  // Every human seat may act at any time (real time); computer snakes are driven by the engine.
  activeSeats: (state) => (state.over ? [] : humanSeats(state)),
  validate,
  apply: play,
  view: viewOf,
  status,
  legalActions,
};
