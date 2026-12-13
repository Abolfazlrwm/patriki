import { useBoardMotion } from '@patriki/ui';
/**
 * Light-cycle renderer: a canvas arena, round score and a start/pause button. Space starts or
 * pauses. Arrow keys or WASD steer; with two players on one keyboard, WASD steers the first cycle
 * and the arrow keys the second. On-screen buttons steer on touch screens. Turns are collected
 * between ticks and sent with the next tick.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, LiveRegion } from '@patriki/ui';
import {
  EMPTY,
  opposite,
  type Dir,
  type TronAction,
  type TronEvent,
  type TronView,
} from '../engine/rules.js';

export type TronBoardProps = GameRendererProps<TronView, TronAction, TronEvent>;

const COLORS = [
  { trail: '#06b6d4', head: '#ecfeff' },
  { trail: '#f97316', head: '#fff7ed' },
] as const;
const CELL = 12;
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

export function TronBoard({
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
}: TronBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'round.won') {
      paint.effect(`tron-wins-${event.data.cycle}`, 'score');
      paint.burst(`tron-wins-${event.data.cycle}`, 100);
    }
    if (event.type === 'round.drawn') paint.effect('tron-banner', 'lift');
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

  const steer = useCallback(
    (cycle: number, dir: Dir) => {
      if (networkSteer) {
        if (canAct && cycle === seat) networkSteer(dir);
        return;
      }
      const current = latest.current.cycles[cycle];
      if (!current || current.bot || dir === opposite(current.dir)) return;
      if (dir === current.dir) turns.current.delete(cycle);
      else turns.current.set(cycle, dir);
    },
    [networkSteer, canAct, seat],
  );

  useEffect(() => {
    if (networkSteer || !running || !live) return;
    const id = window.setInterval(() => {
      if (pending.current !== null) return;
      const batch = [...turns.current].map(([cycle, dir]) => ({ cycle, dir }));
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
      const arrow = ARROWS[event.key];
      const wasd = WASD[event.key];
      if (arrow) {
        event.preventDefault();
        steer(latest.current.shared ? 1 : 0, arrow);
      } else if (wasd) steer(0, wasd);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steer, networkSteer, seat]);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.fillStyle = '#020617';
    context.fillRect(0, 0, view.width * CELL, view.height * CELL);
    context.strokeStyle = '#1e293b';
    context.lineWidth = 1;
    for (let column = 0; column <= view.width; column += 4) {
      context.beginPath();
      context.moveTo(column * CELL + 0.5, 0);
      context.lineTo(column * CELL + 0.5, view.height * CELL);
      context.stroke();
    }
    for (let row = 0; row <= view.height; row += 4) {
      context.beginPath();
      context.moveTo(0, row * CELL + 0.5);
      context.lineTo(view.width * CELL, row * CELL + 0.5);
      context.stroke();
    }
    view.grid.forEach((owner, cell) => {
      if (owner === EMPTY) return;
      context.fillStyle = COLORS[owner]?.trail ?? '#94a3b8';
      context.fillRect((cell % view.width) * CELL, Math.floor(cell / view.width) * CELL, CELL, CELL);
      context.fillStyle = '#fff3';
      context.fillRect(
        (cell % view.width) * CELL + 2,
        Math.floor(cell / view.width) * CELL + 2,
        CELL - 4,
        CELL - 4,
      );
    });
    view.cycles.forEach((cycle, index) => {
      context.fillStyle = cycle.alive ? (COLORS[index]?.head ?? '#fff') : '#ef4444';
      context.fillRect(
        (cycle.head % view.width) * CELL + 2,
        Math.floor(cycle.head / view.width) * CELL + 2,
        CELL - 4,
        CELL - 4,
      );
    });
  }, [view]);

  const last = recent.at(-1)?.events.at(-1);
  const message =
    last?.type === 'round.won'
      ? t('tron.announce.round', { player: name(last.data.cycle) })
      : last?.type === 'round.drawn'
        ? t('tron.announce.draw')
        : '';
  const banner =
    view.pause > 0 && view.lastRound !== null
      ? view.lastRound === 'draw'
        ? t('tron.announce.draw')
        : t('tron.announce.round', { player: name(view.lastRound) })
      : view.pause > 0
        ? t('tron.get-ready', { round: view.round })
        : '';
  const pad = (cycle: number) => (
    <div
      className="grid w-36 grid-cols-3 gap-1"
      role="group"
      aria-label={t('tron.controls', { player: name(cycle) })}
      dir="ltr"
    >
      {(['up', 'left', 'right', 'down'] as const).map((dir) => (
        <Button
          key={dir}
          variant="secondary"
          className={PAD_CLASS[dir]}
          aria-label={t(`tron.dir.${dir}`)}
          onClick={() => steer(cycle, dir)}
        >
          {ICONS[dir]}
        </Button>
      ))}
    </div>
  );
  return (
    <div ref={motion} data-game-surface="tron" className="mx-auto w-full max-w-4xl space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {view.cycles.map((_, index) => (
          <span
            key={index}
            className="flex items-center gap-2 rounded-full border border-border px-3 py-1 text-sm font-semibold"
            data-testid={`tron-wins-${index}`}
          >
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-full"
              style={{ background: COLORS[index]?.trail }}
            />
            {t('tron.wins', { player: name(index), wins: view.wins[index] ?? 0, needed: view.needed })}
          </span>
        ))}
        <span className="text-sm text-muted-foreground">{t('tron.round', { round: view.round })}</span>
        {!networkSteer && (
          <Button
            variant={running ? 'secondary' : 'primary'}
            disabled={view.over}
            onClick={() => setRunning((value) => !value)}
            data-testid="tron-start"
          >
            {running ? t('tron.pause') : t('tron.start')}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {networkSteer ? t('lan.steerHelp') : view.shared ? t('tron.help.shared') : t('tron.help')}
      </p>
      <div className="relative">
        <canvas
          ref={canvas}
          width={view.width * CELL}
          height={view.height * CELL}
          className="w-full rounded-xl"
          role="img"
          aria-label={t('tron.board', { round: view.round })}
          data-testid="tron-board"
        />
        {banner && (
          <p
            className="pointer-events-none absolute start-0 end-0 top-4 text-center text-lg font-bold text-white drop-shadow"
            data-testid="tron-banner"
          >
            {banner}
          </p>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-6">
        {networkSteer ? seat !== null && pad(seat) : pad(0)}
        {!networkSteer && view.shared && pad(1)}
      </div>
      <LiveRegion message={message} />
    </div>
  );
}
