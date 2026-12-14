import { useBoardMotion } from '@patriki/ui';
/**
 * Dots and Boxes renderer: an SVG of dots with a transparent, focusable button over every line.
 * Claimed boxes are filled with the owner's color and initial; drawn lines show who drew last.
 */
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { LiveRegion } from '@patriki/ui';
import {
  horizontalCount,
  type DotsAndBoxesAction,
  type DotsAndBoxesEvent,
  type DotsAndBoxesView,
} from '../engine/rules.js';

export type DotsAndBoxesBoardProps = GameRendererProps<
  DotsAndBoxesView,
  DotsAndBoxesAction,
  DotsAndBoxesEvent
>;

const GAP = 100;
const PAD = 20;
const COLORS = ['var(--disc-0)', 'var(--disc-1)'];

export function DotsAndBoxesBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  reducedMotion,
}: DotsAndBoxesBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type !== 'line.drawn') return;
    // The pen stroke is drawn between its two dots; every box it closes is then stamped.
    paint.draw(`dots-stroke-${event.data.line}`);
    event.data.claimed.forEach((box, index) => {
      paint.effect(`dots-box-${box}`, 'settle', 150 + index * 90);
      paint.ring(`dots-box-${box}`, 'prize', 170 + index * 90);
    });
  });
  const { rows, columns, lines, boxes } = view;
  const h = horizontalCount(rows, columns);
  const width = columns * GAP + PAD * 2;
  const height = rows * GAP + PAD * 2;
  const name = (seat: number) => players.find((player) => player.seat === seat)?.displayName ?? '';
  const enabled = canAct && pendingActionId === null;
  const geometry = (line: number) => {
    if (line < h) {
      const row = Math.floor(line / columns);
      const column = line % columns;
      return {
        x1: PAD + column * GAP,
        y1: PAD + row * GAP,
        x2: PAD + (column + 1) * GAP,
        y2: PAD + row * GAP,
        label: t('dots-and-boxes.line.h', { row: row + 1, column: column + 1 }),
      };
    }
    const v = line - h;
    const row = Math.floor(v / (columns + 1));
    const column = v % (columns + 1);
    return {
      x1: PAD + column * GAP,
      y1: PAD + row * GAP,
      x2: PAD + column * GAP,
      y2: PAD + (row + 1) * GAP,
      label: t('dots-and-boxes.line.v', { row: row + 1, column: column + 1 }),
    };
  };
  const drawn = recent.at(-1)?.events.find((event) => event.type === 'line.drawn');
  let message = '';
  if (drawn) {
    message =
      drawn.data.claimed.length > 0
        ? t('dots-and-boxes.claimed', { player: name(drawn.data.seat), count: drawn.data.claimed.length })
        : t('dots-and-boxes.announce', { player: name(drawn.data.seat) });
  }
  return (
    <div
      ref={motion}
      data-game-surface="dots-and-boxes"
      className="mx-auto w-full max-w-[min(92vw,34rem,calc(100dvh_-_22rem))] space-y-3"
    >
      <p className="text-center font-semibold">
        {t('dots-and-boxes.score', { first: name(0), second: name(1), a: view.scores[0], b: view.scores[1] })}
      </p>
      <div role="group" aria-label={t('dots-and-boxes.board.label')} className="relative" dir="ltr">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block h-auto w-full rounded-ui bg-surface"
          aria-hidden="true"
        >
          {boxes.map((owner, box) =>
            owner < 0 ? null : (
              <g key={box} data-motion={`dots-box-${box}`}>
                <rect
                  x={PAD + (box % columns) * GAP + 6}
                  y={PAD + Math.floor(box / columns) * GAP + 6}
                  width={GAP - 12}
                  height={GAP - 12}
                  rx={8}
                  fill={COLORS[owner]}
                  opacity={0.75}
                />
                <text
                  x={PAD + (box % columns) * GAP + GAP / 2}
                  y={PAD + Math.floor(box / columns) * GAP + GAP / 2 + 12}
                  textAnchor="middle"
                  fontSize="36"
                  fontWeight="800"
                  fill="var(--foreground)"
                >
                  {owner === 0 ? '●' : '✕'}
                </text>
              </g>
            ),
          )}
          {lines.map((isDrawn, line) => {
            const g = geometry(line);
            return isDrawn ? (
              <line
                key={line}
                data-motion={`dots-stroke-${line}`}
                x1={g.x1}
                y1={g.y1}
                x2={g.x2}
                y2={g.y2}
                stroke={line === view.lastLine ? 'var(--primary)' : 'var(--foreground)'}
                strokeWidth={10}
                strokeLinecap="round"
              />
            ) : null;
          })}
          {Array.from({ length: (rows + 1) * (columns + 1) }, (_, dot) => (
            <circle
              key={dot}
              cx={PAD + (dot % (columns + 1)) * GAP}
              cy={PAD + Math.floor(dot / (columns + 1)) * GAP}
              r={9}
              fill="var(--foreground)"
            />
          ))}
        </svg>
        {lines.map((isDrawn, line) => {
          const g = geometry(line);
          const horizontal = g.y1 === g.y2;
          const style = horizontal
            ? {
                insetInlineStart: `${((g.x1 + 14) / width) * 100}%`,
                top: `${((g.y1 - 14) / height) * 100}%`,
                width: `${((GAP - 28) / width) * 100}%`,
                height: `${(28 / height) * 100}%`,
              }
            : {
                insetInlineStart: `${((g.x1 - 14) / width) * 100}%`,
                top: `${((g.y1 + 14) / height) * 100}%`,
                width: `${(28 / width) * 100}%`,
                height: `${((GAP - 28) / height) * 100}%`,
              };
          return (
            <button
              key={line}
              type="button"
              data-testid={`dots-line-${line}`}
              aria-label={isDrawn ? t('dots-and-boxes.line.drawn', { line: g.label }) : g.label}
              aria-disabled={!enabled || isDrawn}
              onClick={() => {
                if (enabled && !isDrawn) dispatch({ type: 'line', line });
              }}
              className="absolute rounded-full transition hover:bg-primary/40 focus-visible:bg-primary/40 aria-disabled:hover:bg-transparent"
              style={style}
            />
          );
        })}
      </div>
      <LiveRegion message={message} />
    </div>
  );
}
