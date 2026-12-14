import { useBoardMotion } from '@patriki/ui';
/**
 * Go renderer: an SVG goban (lines, star points, stones on intersections). The last stone is
 * marked; points where the player to move may not play (suicide or a repeated position) are shown
 * with a small cross while it is that player's turn. One point is in the tab order; arrow keys move
 * between points and Enter or Space places a stone. The board keeps its orientation in both
 * languages.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, LiveRegion } from '@patriki/ui';
import { EMPTY, type GoAction, type GoEvent, type GoView } from '../engine/rules.js';

export type GoBoardProps = GameRendererProps<GoView, GoAction, GoEvent>;

const GAP = 32;
const MARGIN = 24;

function starPoints(size: number): number[] {
  const edge = size >= 13 ? 3 : 2;
  const far = size - 1 - edge;
  const middle = (size - 1) / 2;
  return [
    [edge, edge],
    [edge, far],
    [far, edge],
    [far, far],
    [middle, middle],
  ].map(([r, c]) => (r ?? 0) * size + (c ?? 0));
}

export function GoBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  reducedMotion,
}: GoBoardProps) {
  // The stones this device showed before the newest batch: captured stones are the ones that left.
  const shown = useRef(view.board);
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'stone.placed') {
      paint.effect(`go-stone-${event.data.point}`, 'settle');
      if (event.data.captured) {
        view.board
          .flatMap((value, point) => (value === EMPTY && shown.current[point] !== EMPTY ? [point] : []))
          .slice(0, 8)
          .forEach((point, index) => paint.ring(`go-point-${point}`, 'impact', 40 + index * 25));
        paint.effect(`go-score-${event.data.seat}`, 'score', 120);
      }
    }
    if (event.type === 'turn.passed') paint.effect('go-pass-hint', 'lift');
  });
  useEffect(() => {
    shown.current = view.board;
  }, [view.board]);
  const { size } = view;
  const [focus, setFocus] = useState(Math.floor((size * size) / 2));
  const points = useRef<(SVGGElement | null)[]>([]);
  const enabled = canAct && pendingActionId === null && !view.over;
  const forbidden = new Set(enabled ? view.forbidden : []);
  const name = (seat: number) => players.find((player) => player.seat === seat)?.displayName ?? '';
  const span = GAP * (size - 1) + MARGIN * 2;
  const at = (point: number) => ({
    x: MARGIN + (point % size) * GAP,
    y: MARGIN + Math.floor(point / size) * GAP,
  });
  const place = (point: number) => {
    if (enabled && view.board[point] === EMPTY && !forbidden.has(point)) dispatch({ type: 'place', point });
  };
  const onKey = (event: KeyboardEvent<SVGGElement>, point: number) => {
    const row = Math.floor(point / size);
    const column = point % size;
    const moves: Readonly<Record<string, number>> = {
      ArrowLeft: row * size + Math.max(0, column - 1),
      ArrowRight: row * size + Math.min(size - 1, column + 1),
      ArrowUp: Math.max(0, row - 1) * size + column,
      ArrowDown: Math.min(size - 1, row + 1) * size + column,
    };
    const target = moves[event.key];
    if (target !== undefined) {
      event.preventDefault();
      setFocus(target);
      points.current[target]?.focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      place(point);
    }
  };
  const label = (point: number) => {
    const value = view.board[point];
    const where = t('go.point', { row: Math.floor(point / size) + 1, column: (point % size) + 1 });
    if (value === 0) return `${where}: ${t('go.black')}`;
    if (value === 1) return `${where}: ${t('go.white')}`;
    return `${where}: ${forbidden.has(point) ? t('go.forbidden') : t('go.empty')}`;
  };
  const last = recent.at(-1)?.events[0];
  const message =
    last?.type === 'stone.placed'
      ? t('go.announce.placed', {
          player: name(last.data.seat),
          row: Math.floor(last.data.point / size) + 1,
          column: (last.data.point % size) + 1,
          captured: last.data.captured,
        })
      : last?.type === 'turn.passed'
        ? t('go.announce.passed', { player: name(last.data.seat) })
        : '';
  const stars = new Set(starPoints(size));
  return (
    <div ref={motion} data-game-surface="go" className="mx-auto w-full max-w-2xl space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold">
        {([0, 1] as const).map((seat) => (
          <span
            key={seat}
            className="flex items-center gap-2"
            data-testid={`go-score-${seat}`}
            data-current={!view.over && view.turn === seat}
          >
            <span
              aria-hidden="true"
              className="inline-block h-3.5 w-3.5 rounded-full border border-slate-500"
              style={{ background: seat === 0 ? '#111827' : '#f8fafc' }}
            />
            {t(seat === 0 ? 'go.side.black' : 'go.side.white', {
              player: name(seat),
              score: view.score[seat] ?? 0,
              captures: view.captures[seat] ?? 0,
            })}
          </span>
        ))}
        <span className="text-xs font-normal text-[var(--color-text-muted)]">
          {t('go.moves', { moves: view.moves, limit: view.moveLimit })}
        </span>
        <Button
          variant="secondary"
          disabled={!enabled}
          onClick={() => dispatch({ type: 'pass' })}
          data-testid="go-pass"
        >
          {t('go.pass')}
        </Button>
      </div>
      {view.passes > 0 && !view.over && (
        <p className="text-sm text-[var(--color-text-muted)]" data-testid="go-pass-hint">
          {t('go.pass-hint')}
        </p>
      )}
      <div dir="ltr">
        <svg
          viewBox={`0 0 ${span} ${span}`}
          className="w-full rounded-lg"
          role="grid"
          aria-label={t('go.board', { size })}
          data-testid="go-board"
        >
          <rect x={0} y={0} width={span} height={span} rx={10} fill="#dcb06b" />
          {Array.from({ length: size }, (_, line) => (
            <g key={`line-${line}`} stroke="#5b4320" strokeWidth={1}>
              <line x1={MARGIN} y1={MARGIN + line * GAP} x2={span - MARGIN} y2={MARGIN + line * GAP} />
              <line x1={MARGIN + line * GAP} y1={MARGIN} x2={MARGIN + line * GAP} y2={span - MARGIN} />
            </g>
          ))}
          {[...stars].map((point) => {
            const { x, y } = at(point);
            return <circle key={`star-${point}`} cx={x} cy={y} r={3.5} fill="#5b4320" />;
          })}
          {view.board.map((value, point) => {
            const { x, y } = at(point);
            const free = enabled && value === EMPTY && !forbidden.has(point);
            return (
              <g
                key={point}
                role="gridcell"
                tabIndex={point === focus ? 0 : -1}
                aria-label={label(point)}
                aria-disabled={!free}
                data-testid={`go-point-${point}`}
                data-value={value}
                ref={(element) => {
                  points.current[point] = element;
                }}
                onClick={() => place(point)}
                onFocus={() => setFocus(point)}
                onKeyDown={(event) => onKey(event, point)}
                className={free ? 'cursor-pointer focus:outline-none' : 'focus:outline-none'}
              >
                <rect x={x - GAP / 2} y={y - GAP / 2} width={GAP} height={GAP} fill="transparent" />
                {value === EMPTY && point === focus && (
                  <circle cx={x} cy={y} r={GAP * 0.44} fill="none" stroke="#1e293b" strokeWidth={2} />
                )}
                {value === EMPTY && forbidden.has(point) && (
                  <path
                    d={`M${x - 4} ${y - 4} L${x + 4} ${y + 4} M${x + 4} ${y - 4} L${x - 4} ${y + 4}`}
                    stroke="#991b1b"
                    strokeWidth={1.5}
                  />
                )}
                {value !== EMPTY && (
                  <circle
                    data-motion={`go-stone-${point}`}
                    cx={x}
                    cy={y}
                    r={GAP * 0.46}
                    fill={value === 0 ? '#111827' : '#f8fafc'}
                    stroke={point === focus ? '#2563eb' : '#1f2937'}
                    strokeWidth={point === focus ? 2.5 : 1}
                  />
                )}
                {view.last === point && value !== EMPTY && (
                  <circle cx={x} cy={y} r={GAP * 0.14} fill={value === 0 ? '#f8fafc' : '#111827'} />
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <LiveRegion message={message} />
    </div>
  );
}
