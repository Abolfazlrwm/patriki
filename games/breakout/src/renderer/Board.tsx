import { useBoardMotion } from '@patriki/ui';
/**
 * Breakout renderer: a canvas field with score, lives and level. Move the paddle with the mouse,
 * a finger or the arrow keys; click, tap or press Space to launch the ball. The game starts paused
 * (Start button or Space), and P pauses.
 */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, LiveRegion } from '@patriki/ui';
import { brickRect, type BreakoutAction, type BreakoutEvent, type BreakoutView } from '../engine/rules.js';

export type BreakoutBoardProps = GameRendererProps<BreakoutView, BreakoutAction, BreakoutEvent>;

const ROW_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#6366f1'] as const;
const SCALE = 2;

export function BreakoutBoard({
  view,
  canAct,
  dispatch,
  t,
  recent,
  pendingActionId,
  reducedMotion,
}: BreakoutBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'brick.hit') {
      const brick = brickRect(event.data.brick);
      paint.spot(
        'breakout-board',
        (brick.x + brick.width / 2) / view.field.width,
        (brick.y + brick.height / 2) / view.field.height,
        'burst',
      );
      paint.effect('breakout-score', 'score');
    }
    if (event.type === 'ball.lost') paint.ring('breakout-score', 'impact');
    if (event.type === 'level.cleared') paint.ring('breakout-score', 'prize');
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(false);
  const aim = useRef<number | null>(null);
  const keys = useRef({ left: false, right: false });
  const launch = useRef(false);
  const pending = useRef(pendingActionId);
  const latest = useRef(view);
  // Keep the latest values for the timer and key handlers (refs are updated after rendering).
  useLayoutEffect(() => {
    pending.current = pendingActionId;
    latest.current = view;
  });
  const live = !view.over && (canAct || pendingActionId !== null);

  useEffect(() => {
    if (!running || !live) return;
    const id = window.setInterval(() => {
      if (pending.current !== null) return;
      const current = latest.current;
      let target = aim.current;
      if (keys.current.left !== keys.current.right) {
        target = Math.max(
          0,
          Math.min(current.field.width, current.paddle.x + (keys.current.left ? -40 : 40)),
        );
        aim.current = null;
      }
      const fire = launch.current;
      launch.current = false;
      dispatch({ type: 'tick', aim: target === null ? null : Math.round(target * 10) / 10, launch: fire });
    }, view.tickMs);
    return () => window.clearInterval(id);
  }, [running, live, view.tickMs, dispatch]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent, down: boolean) => {
      if (
        event.target instanceof HTMLElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)
      )
        return;
      if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
        event.preventDefault();
        keys.current.left = down;
      } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
        event.preventDefault();
        keys.current.right = down;
      } else if (down && event.key === ' ') {
        event.preventDefault();
        if (latest.current.over) return;
        setRunning(true);
        launch.current = true;
      } else if (down && (event.key === 'p' || event.key === 'P')) {
        setRunning((value) => !value);
      }
    };
    const onDown = (event: KeyboardEvent) => onKey(event, true);
    const onUp = (event: KeyboardEvent) => onKey(event, false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    context.fillStyle = '#0b1120';
    context.fillRect(0, 0, view.field.width, view.field.height);
    for (const brick of view.bricks) {
      context.fillStyle = ROW_COLORS[brick.row % ROW_COLORS.length] ?? '#64748b';
      context.fillRect(brick.x, brick.y, brick.width, brick.height);
      context.fillStyle = '#ffffff55';
      context.fillRect(brick.x, brick.y, brick.width, 1.5);
    }
    context.fillStyle = '#e2e8f0';
    context.fillRect(
      view.paddle.x - view.paddle.width / 2,
      view.paddle.y,
      view.paddle.width,
      view.paddle.height,
    );
    context.beginPath();
    context.arc(view.ball.x, view.ball.y, view.ball.size / 2, 0, Math.PI * 2);
    context.fillStyle = '#facc15';
    context.fill();
  }, [view]);

  const onPointer = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    aim.current = Math.max(
      0,
      Math.min(view.field.width, ((event.clientX - rect.left) / rect.width) * view.field.width),
    );
  };
  const last = recent.at(-1)?.events.at(-1);
  const message =
    last?.type === 'ball.lost'
      ? t('breakout.announce.lost', { lives: last.data.lives })
      : last?.type === 'level.cleared'
        ? t('breakout.announce.cleared', { level: last.data.level })
        : '';
  return (
    <div ref={motion} data-game-surface="breakout" className="mx-auto w-full max-w-3xl space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold">
        <span data-testid="breakout-score">{t('breakout.score', { score: view.score })}</span>
        <span>{t('breakout.lives', { lives: view.lives })}</span>
        <span>{t('breakout.level', { level: view.level })}</span>
        <Button
          variant={running ? 'secondary' : 'primary'}
          disabled={view.over}
          onClick={() => setRunning((value) => !value)}
          data-testid="breakout-start"
        >
          {running ? t('breakout.pause') : t('breakout.start')}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{t('breakout.help')}</p>
      <div className="relative" dir="ltr">
        <canvas
          ref={canvas}
          width={view.field.width * SCALE}
          height={view.field.height * SCALE}
          className="w-full touch-none rounded-xl"
          role="img"
          aria-label={t('breakout.board', { bricks: view.bricks.length })}
          data-testid="breakout-board"
          onPointerMove={onPointer}
          onPointerDown={(event) => {
            onPointer(event);
            if (!view.over) {
              setRunning(true);
              launch.current = true;
            }
          }}
        />
        {view.serving && !view.over && (
          <p className="pointer-events-none absolute start-0 end-0 bottom-16 text-center font-semibold text-white">
            {t('breakout.serve')}
          </p>
        )}
      </div>
      <LiveRegion message={message} />
    </div>
  );
}
