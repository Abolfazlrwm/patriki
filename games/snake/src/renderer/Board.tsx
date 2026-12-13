import { useBoardMotion } from '@patriki/ui';
/**
 * Snake renderer: a canvas board with score chips. The game starts paused; Space (or the button)
 * starts and pauses it. Arrow keys or WASD steer; with two players on one keyboard, WASD steers the
 * first snake and the arrow keys the second. On-screen buttons steer on touch screens. Turns are
 * collected between ticks and sent with the next tick.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, LiveRegion } from '@patriki/ui';
import { opposite, type Dir, type SnakeAction, type SnakeEvent, type SnakeView } from '../engine/rules.js';

export type SnakeBoardProps = GameRendererProps<SnakeView, SnakeAction, SnakeEvent>;

const COLORS = [
  { body: '#14b8a6', head: '#0f766e' },
  { body: '#f59e0b', head: '#b45309' },
] as const;
const CELL = 20;
const ARROWS: Readonly<Record<string, Dir>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};
const WASD: Readonly<Record<string, Dir>> = {
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
};
const PAD_CLASS: Readonly<Record<Dir, string>> = {
  up: 'col-start-2',
  down: 'col-start-2',
  left: 'col-start-1',
  right: '',
};
const ICONS: Readonly<Record<Dir, string>> = { up: '↑', down: '↓', left: '←', right: '→' };

export function SnakeBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  seat,
  networkSteer,
  reducedMotion,
}: SnakeBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    const head = view.snakes[event.data.snake]?.body[0];
    if (head !== undefined)
      paint.spot(
        'snake-board',
        ((head % view.size) + 0.5) / view.size,
        (Math.floor(head / view.size) + 0.5) / view.size,
        event.type === 'apple.eaten' ? 'burst' : 'impact',
      );
    if (event.type === 'apple.eaten') paint.effect(`snake-score-${event.data.snake}`, 'score');
    if (event.type === 'snake.crashed') paint.ring(`snake-score-${event.data.snake}`, 'impact');
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(false);
  const turns = useRef(new Map<number, Dir>());
  const pending = useRef(pendingActionId);
  const latest = useRef(view);
  // Keep the latest values for the timer and key handlers (refs are updated after rendering).
  useLayoutEffect(() => {
    pending.current = pendingActionId;
    latest.current = view;
  });
  const live = !view.over && (canAct || pendingActionId !== null);
  const name = (seat: number) => players.find((player) => player.seat === seat)?.displayName ?? '';
  const humans = view.snakes.flatMap((snake, index) => (snake.bot ? [] : [index]));

  const steer = useCallback(
    (snake: number, dir: Dir) => {
      if (networkSteer) {
        if (canAct && snake === seat) networkSteer(dir);
        return;
      }
      const current = latest.current.snakes[snake];
      if (!current || current.bot || !current.alive || dir === opposite(current.dir) || dir === current.dir) {
        if (current && dir === current.dir) turns.current.delete(snake);
        return;
      }
      turns.current.set(snake, dir);
    },
    [networkSteer, canAct, seat],
  );

  useEffect(() => {
    if (networkSteer || !running || !live) return;
    const id = window.setInterval(() => {
      if (pending.current !== null) return;
      const batch = [...turns.current].map(([snake, dir]) => ({ snake, dir }));
      turns.current.clear();
      dispatch({ type: 'tick', turns: batch });
    }, view.tickMs);
    return () => window.clearInterval(id);
  }, [running, live, view.tickMs, dispatch, networkSteer]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)
      )
        return;
      if (networkSteer) {
        const direction = ARROWS[event.key] ?? WASD[event.key];
        if (direction && seat !== null) {
          event.preventDefault();
          steer(seat, direction);
        }
        return;
      }
      if (event.key === ' ') {
        event.preventDefault();
        if (!latest.current.over) setRunning((value) => !value);
        return;
      }
      const shared = latest.current.shared;
      const arrow = ARROWS[event.key];
      const wasd = WASD[event.key];
      if (arrow) {
        event.preventDefault();
        steer(shared ? 1 : 0, arrow);
      } else if (wasd) steer(0, wasd);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steer, networkSteer, seat]);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const size = view.size * CELL;
    context.fillStyle = '#0f172a';
    context.fillRect(0, 0, size, size);
    context.fillStyle = '#1e293b';
    for (let row = 0; row < view.size; row += 1)
      for (let column = row % 2; column < view.size; column += 2)
        context.fillRect(column * CELL, row * CELL, CELL, CELL);
    context.fillStyle = '#ef4444';
    for (const apple of view.apples) {
      context.beginPath();
      context.arc(
        (apple % view.size) * CELL + CELL / 2,
        Math.floor(apple / view.size) * CELL + CELL / 2,
        CELL * 0.38,
        0,
        Math.PI * 2,
      );
      context.fill();
    }
    view.snakes.forEach((snake, index) => {
      const color = COLORS[index] ?? COLORS[0];
      snake.body.forEach((cell, i) => {
        context.fillStyle = snake.alive ? (i === 0 ? color.head : color.body) : '#64748b';
        context.fillRect(
          (cell % view.size) * CELL + 1,
          Math.floor(cell / view.size) * CELL + 1,
          CELL - 2,
          CELL - 2,
        );
      });
    });
  }, [view]);

  const last = recent.at(-1)?.events.at(-1);
  const message =
    last?.type === 'apple.eaten'
      ? t('snake.announce.apple', { player: name(last.data.snake), score: last.data.score })
      : last?.type === 'snake.crashed'
        ? t('snake.announce.crash', { player: name(last.data.snake) })
        : '';
  const pad = (snake: number) => (
    <div
      className="grid w-36 grid-cols-3 gap-1"
      role="group"
      aria-label={t('snake.controls', { player: name(snake) })}
      dir="ltr"
    >
      {(['up', 'left', 'right', 'down'] as const).map((dir) => (
        <Button
          key={dir}
          variant="secondary"
          className={PAD_CLASS[dir]}
          aria-label={t(`snake.dir.${dir}`)}
          onClick={() => steer(snake, dir)}
        >
          {ICONS[dir]}
        </Button>
      ))}
    </div>
  );
  return (
    <div ref={motion} data-game-surface="snake" className="mx-auto w-full max-w-3xl space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {view.snakes.map((snake, index) => (
          <span
            key={index}
            className="flex items-center gap-2 rounded-full border border-border px-3 py-1 text-sm font-semibold"
            data-testid={`snake-score-${index}`}
          >
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-full"
              style={{ background: COLORS[index]?.body }}
            />
            {t('snake.score', { player: name(index), score: snake.score })}
            {!snake.alive && <span className="text-destructive">· {t('snake.crashed')}</span>}
          </span>
        ))}
        {!networkSteer && (
          <Button
            variant={running ? 'secondary' : 'primary'}
            disabled={view.over}
            onClick={() => setRunning((value) => !value)}
            data-testid="snake-start"
          >
            {running ? t('snake.pause') : t('snake.start')}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {networkSteer ? t('lan.steerHelp') : view.shared ? t('snake.help.shared') : t('snake.help')}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        {!networkSteer && view.shared && pad(0)}
        <canvas
          ref={canvas}
          width={view.size * CELL}
          height={view.size * CELL}
          className="aspect-square w-full max-w-[28rem] rounded-xl"
          role="img"
          aria-label={t('snake.board', { score: view.snakes[0]?.score ?? 0 })}
          data-testid="snake-board"
        />
        {networkSteer ? seat !== null && pad(seat) : pad(view.shared ? 1 : (humans[0] ?? 0))}
      </div>
      <LiveRegion message={message} />
    </div>
  );
}
