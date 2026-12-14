import { useBoardMotion } from '@patriki/ui';
/**
 * Backgammon renderer. The board keeps one orientation in both languages: points 12–23 across the
 * top, 11–0 across the bottom, the bar in the middle and the bear-off trays on the right. Light
 * (seat 0) travels anticlockwise to the bottom-right home board, dark (seat 1) clockwise to the
 * top-right one. Choose a checker, then one of the highlighted destinations; every point is a
 * button with a spoken description, so the board works with the keyboard and screen readers.
 */
import { useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, cx, LiveRegion } from '@patriki/ui';
import {
  countOn,
  type BackgammonAction,
  type BackgammonEvent,
  type BackgammonView,
  type From,
  type Seat,
  type Step,
  type To,
} from '../engine/rules.js';

export type BackgammonBoardProps = GameRendererProps<BackgammonView, BackgammonAction, BackgammonEvent>;

const LIGHT = '#f6f0e2';
const DARK = '#3b2417';
const TOP = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const BOTTOM = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];

function Checkers({
  count,
  color,
  fromTop,
  point,
}: {
  readonly point: number;
  readonly count: number;
  readonly color: string;
  readonly fromTop: boolean;
}) {
  const shown = Math.min(count, 5);
  return (
    <g>
      {Array.from({ length: shown }, (_, index) => {
        const cy = fromTop ? 9 + index * 17 : 151 - index * 17;
        return (
          <circle
            key={index}
            data-motion={index === shown - 1 ? `checker-top-${point}` : undefined}
            cx={20}
            cy={cy}
            r={8}
            fill={color}
            stroke="#121526"
            strokeWidth={1.5}
          />
        );
      })}
      {count > 5 ? (
        <text
          x={20}
          y={fromTop ? 9 + 4 * 17 + 4 : 151 - 4 * 17 + 4}
          textAnchor="middle"
          fontSize={10}
          fontWeight={700}
          fill={color === LIGHT ? '#121526' : '#f6f0e2'}
        >
          {count}
        </text>
      ) : null}
    </g>
  );
}

export function BackgammonBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  seat,
  recent,
  pendingActionId,
  reducedMotion,
}: BackgammonBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'dice.rolled' || event.type === 'turn.skipped')
      paint.effect('backgammon-dice', 'roll');
    if (event.type === 'checker.moved') {
      const to =
        typeof event.data.to === 'number'
          ? `backgammon-point-${event.data.to}`
          : `backgammon-off-${event.data.seat}`;
      const from = event.data.from === 'bar' ? 'backgammon-bar' : `backgammon-point-${event.data.from}`;
      const arriving = typeof event.data.to === 'number' ? `checker-top-${event.data.to}` : undefined;
      paint.flight(
        from,
        arriving ?? to,
        { background: event.data.seat === 0 ? LIGHT : DARK, border: '1.5px solid #352522', size: 22 },
        arriving,
      );
      if (event.data.hit) paint.burst(arriving ?? to, 200);
      if (!arriving) paint.ring(to, 'prize', 175);
    }
  });
  const [selected, setSelected] = useState<From | null>(null);
  const enabled = canAct && pendingActionId === null && !view.over;
  const me: Seat = seat === 1 ? 1 : seat === 0 ? 0 : view.turn;
  const name = (s: number) => players.find((player) => player.seat === s)?.displayName ?? '';
  const pointNumber = (index: number) => (me === 0 ? index + 1 : 24 - index);
  const sources = new Set(view.legal.map((step) => step.from));
  const targets: Step[] = selected === null ? [] : view.legal.filter((step) => step.from === selected);
  const targetFor = (to: To) => targets.find((step) => step.to === to);
  const move = (step: Step) => {
    setSelected(null);
    dispatch({ type: 'move', from: step.from, die: step.die });
  };
  const choose = (from: From) => {
    if (!enabled) return;
    setSelected(sources.has(from) && selected !== from ? from : null);
  };
  const clickPoint = (index: number) => {
    const target = enabled ? targetFor(index) : undefined;
    if (target) move(target);
    else choose(index);
  };
  const ownerName = (index: number) => {
    if (countOn(view.points, 0, index) > 0) return t('backgammon.light');
    if (countOn(view.points, 1, index) > 0) return t('backgammon.dark');
    return t('backgammon.empty-point');
  };
  const point = (index: number, top: boolean) => {
    const light = countOn(view.points, 0, index);
    const dark = countOn(view.points, 1, index);
    const isTarget = targetFor(index) !== undefined;
    const isSource = enabled && sources.has(index);
    return (
      <button
        key={index}
        type="button"
        data-testid={`backgammon-point-${index}`}
        aria-pressed={selected === index}
        aria-disabled={!(isTarget || isSource)}
        aria-label={t('backgammon.point', {
          point: pointNumber(index),
          count: light + dark,
          owner: ownerName(index),
        })}
        onClick={() => clickPoint(index)}
        className={cx(
          'relative h-40 min-w-0 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
          isSource ? 'cursor-pointer' : 'cursor-default',
          selected === index ? 'bg-accent/30' : '',
          isTarget ? 'bg-success/30 ring-2 ring-success' : '',
        )}
      >
        <svg
          viewBox="0 0 40 160"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <polygon
            points={top ? '2,0 38,0 20,150' : '2,160 38,160 20,10'}
            fill={index % 2 === 0 ? '#b5651d' : '#e3c08d'}
          />
        </svg>
        <svg viewBox="0 0 40 160" className="absolute inset-0 h-full w-full" aria-hidden="true">
          {light > 0 ? <Checkers point={index} count={light} color={LIGHT} fromTop={top} /> : null}
          {dark > 0 ? <Checkers point={index} count={dark} color={DARK} fromTop={top} /> : null}
        </svg>
      </button>
    );
  };
  const barTarget = enabled && sources.has('bar');
  const offTarget = enabled ? targetFor('off') : undefined;
  const offTray = (owner: Seat) => (
    <button
      type="button"
      data-testid={`backgammon-off-${owner}`}
      aria-disabled={!(offTarget && view.turn === owner)}
      aria-label={`${t(owner === 0 ? 'backgammon.light' : 'backgammon.dark')}: ${t('backgammon.off', { count: view.off[owner] })}${offTarget && view.turn === owner ? ` — ${t('backgammon.bear-off')}` : ''}`}
      onClick={() => {
        if (offTarget && view.turn === owner) move(offTarget);
      }}
      className={cx(
        'flex h-40 w-12 flex-col items-center justify-center gap-1 rounded-md border-2 border-[#5a3418] bg-[#7a4a1f] text-xs font-bold text-[#f6f0e2]',
        offTarget && view.turn === owner ? 'cursor-pointer ring-2 ring-success' : 'cursor-default',
      )}
    >
      <span
        aria-hidden="true"
        className="h-4 w-8 rounded-sm"
        style={{ background: owner === 0 ? LIGHT : DARK }}
      />
      <span>{view.off[owner]}</span>
    </button>
  );
  const half = (indices: number[], top: boolean) => (
    <div className="grid flex-1 grid-cols-6 gap-1">{indices.map((index) => point(index, top))}</div>
  );
  const describe = (place: From | To) =>
    place === 'bar'
      ? t('backgammon.from.bar')
      : place === 'off'
        ? t('backgammon.to.off')
        : String(pointNumber(place));
  const lastEvents = recent.at(-1)?.events ?? [];
  const messages: string[] = [];
  for (const event of lastEvents) {
    if (event.type === 'checker.moved') {
      messages.push(
        t('backgammon.announce.move', {
          player: name(event.data.seat),
          from: describe(event.data.from),
          to: describe(event.data.to),
        }),
      );
      if (event.data.hit) messages.push(t('backgammon.announce.hit', { player: name(event.data.seat) }));
    }
    if (event.type === 'turn.skipped')
      messages.push(
        t('backgammon.announce.skip', { player: name(event.data.seat), dice: event.data.dice.join('–') }),
      );
    if (event.type === 'dice.rolled')
      messages.push(
        t('backgammon.announce.roll', { player: name(event.data.seat), dice: event.data.dice.join('–') }),
      );
  }
  return (
    <div ref={motion} data-game-surface="backgammon" className="mx-auto w-full max-w-4xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
        <span data-testid="backgammon-pips-0">
          {t('backgammon.pips', { player: name(0), pips: view.pips[0] })}
        </span>
        <div
          className="flex items-center gap-2"
          aria-label={t('backgammon.dice.remaining', { dice: view.dice.join(' ') })}
          role="group"
          data-testid="backgammon-dice"
        >
          {view.rolled.map((die, index) => (
            <span
              key={index}
              className={cx(
                'flex h-9 w-9 items-center justify-center rounded-md border-2 text-lg font-extrabold',
                view.turn === 0
                  ? 'border-[#121526] bg-[#f6f0e2] text-[#121526]'
                  : 'border-[#f6f0e2] bg-[#3b2417] text-[#f6f0e2]',
              )}
              aria-hidden="true"
            >
              {die}
            </span>
          ))}
          <span className="text-xs text-muted-foreground" aria-hidden="true">
            {view.dice.join(' ')}
          </span>
        </div>
        <span data-testid="backgammon-pips-1">
          {t('backgammon.pips', { player: name(1), pips: view.pips[1] })}
        </span>
      </div>
      <div
        role="group"
        aria-label={t('backgammon.board.label')}
        dir="ltr"
        className="flex gap-2 rounded-xl bg-[#5a3418] p-2"
      >
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex gap-2">
            {half(TOP.slice(0, 6), true)}
            <div className="w-6" aria-hidden="true" />
            {half(TOP.slice(6), true)}
          </div>
          <div className="flex items-center justify-center">
            <button
              type="button"
              data-testid="backgammon-bar"
              aria-pressed={selected === 'bar'}
              aria-disabled={!barTarget}
              aria-label={t('backgammon.bar', { light: view.bar[0], dark: view.bar[1] })}
              onClick={() => choose('bar')}
              className={cx(
                'flex min-h-10 min-w-32 items-center justify-center gap-2 rounded-md bg-[#3b2417] px-3 text-sm font-bold text-[#f6f0e2]',
                barTarget ? 'cursor-pointer ring-2 ring-accent' : 'cursor-default',
                selected === 'bar' ? 'bg-accent/40' : '',
              )}
            >
              <span aria-hidden="true">● {view.bar[0]}</span>
              <span aria-hidden="true">○ {view.bar[1]}</span>
            </button>
          </div>
          <div className="flex gap-2">
            {half(BOTTOM.slice(0, 6), false)}
            <div className="w-6" aria-hidden="true" />
            {half(BOTTOM.slice(6), false)}
          </div>
        </div>
        <div className="flex flex-col justify-between">
          {offTray(1)}
          {offTray(0)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <span>{t('backgammon.select')}</span>
        {selected !== null ? (
          <Button variant="ghost" onClick={() => setSelected(null)} data-testid="backgammon-cancel">
            {t('backgammon.cancel')}
          </Button>
        ) : null}
      </div>
      <LiveRegion message={messages.join(' ')} />
    </div>
  );
}
