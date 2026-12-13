import { useBoardMotion } from '@patriki/ui';
/**
 * Hex renderer: an SVG rhombus of hexagons. Red owns the top and bottom edges, Blue the left and
 * right edges (drawn as coloured borders). One cell is in the tab order; arrow keys move between
 * cells and Enter or Space places a stone. The board keeps its orientation in both languages.
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, LiveRegion } from '@patriki/ui';
import type { HexAction, HexEvent, HexView } from '../engine/rules.js';

export type HexBoardProps = GameRendererProps<HexView, HexAction, HexEvent>;

const RED = '#dc2626';
const BLUE = '#2563eb';
const R = 20;
const W = Math.sqrt(3) * R;

function hexPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (60 * i - 30);
    return `${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`;
  }).join(' ');
}

export function HexBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  reducedMotion,
}: HexBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'stone.placed') {
      // The claimed cell takes its ink; a completed chain then lights up from edge to edge.
      paint.fade(`hex-cell-${event.data.cell}`);
      paint.ring(`hex-cell-${event.data.cell}`, 'gentle', 60);
      view.chain
        .slice(0, 10)
        .forEach((cell, index) => paint.ring(`hex-cell-${cell}`, 'prize', 120 + index * 45));
    }
    if (event.type === 'stones.swapped') {
      paint.fade(`hex-cell-${event.data.cell}`);
      paint.ring(`hex-cell-${event.data.cell}`, 'prize');
    }
  });
  const { size } = view;
  const [focus, setFocus] = useState(Math.floor((size * size) / 2));
  const cells = useRef<(SVGGElement | null)[]>([]);
  const enabled = canAct && pendingActionId === null && view.winner === null;
  const name = (seat: number) => players.find((player) => player.seat === seat)?.displayName ?? '';
  const chain = new Set(view.chain);
  const centre = (cell: number) => {
    const row = Math.floor(cell / size);
    const column = cell % size;
    return { x: W / 2 + 10 + column * W + row * (W / 2), y: R + 10 + row * R * 1.5 };
  };
  const width = W * size + (W / 2) * (size - 1) + 20;
  const height = R * 1.5 * (size - 1) + 2 * R + 20;
  const place = (cell: number) => {
    if (enabled && view.board[cell] === -1) dispatch({ type: 'place', cell });
  };
  const onKey = (event: KeyboardEvent<SVGGElement>, cell: number) => {
    const row = Math.floor(cell / size);
    const column = cell % size;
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
      cells.current[target]?.focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      place(cell);
    }
  };
  const label = (cell: number) => {
    const value = view.board[cell];
    const where = t('hex.cell', { row: Math.floor(cell / size) + 1, column: (cell % size) + 1 });
    return `${where}: ${value === 0 ? t('hex.red') : value === 1 ? t('hex.blue') : t('hex.empty')}`;
  };
  const last = recent.at(-1)?.events[0];
  const message =
    last?.type === 'stone.placed'
      ? t('hex.announce.placed', {
          player: name(last.data.seat),
          row: Math.floor(last.data.cell / size) + 1,
          column: (last.data.cell % size) + 1,
        })
      : last?.type === 'stones.swapped'
        ? t('hex.announce.swapped')
        : '';
  const corner = (cell: number, dx: number, dy: number) => {
    const { x, y } = centre(cell);
    return `${x + dx},${y + dy}`;
  };
  const end = size - 1;
  return (
    <div ref={motion} data-game-surface="hex" className="mx-auto w-full max-w-3xl space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
        <span className="flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-full"
            style={{ background: RED }}
          />
          {t('hex.goal.red', { player: name(0) })}
        </span>
        <span className="flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-full"
            style={{ background: BLUE }}
          />
          {t('hex.goal.blue', { player: name(1) })}
        </span>
        {view.canSwap && enabled && (
          <Button variant="secondary" onClick={() => dispatch({ type: 'swap' })} data-testid="hex-swap">
            {t('hex.swap')}
          </Button>
        )}
      </div>
      <div dir="ltr">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full"
          role="grid"
          aria-label={t('hex.board', { size })}
          data-testid="hex-board"
        >
          <polyline
            points={`${corner(0, -W / 2, -R)} ${corner(end, W / 2, -R)}`}
            stroke={RED}
            strokeWidth={6}
            fill="none"
          />
          <polyline
            points={`${corner(end * size, -W / 2, R)} ${corner(end * size + end, W / 2, R)}`}
            stroke={RED}
            strokeWidth={6}
            fill="none"
          />
          <polyline
            points={`${corner(0, -W / 2, -R / 2)} ${corner(end * size, -W / 2, R / 2)}`}
            stroke={BLUE}
            strokeWidth={6}
            fill="none"
          />
          <polyline
            points={`${corner(end, W / 2, -R / 2)} ${corner(end * size + end, W / 2, R / 2)}`}
            stroke={BLUE}
            strokeWidth={6}
            fill="none"
          />
          {view.board.map((value, cell) => {
            const { x, y } = centre(cell);
            const free = enabled && value === -1;
            return (
              <g
                key={cell}
                role="gridcell"
                tabIndex={cell === focus ? 0 : -1}
                aria-label={label(cell)}
                aria-disabled={!free}
                data-testid={`hex-cell-${cell}`}
                data-value={value}
                ref={(element) => {
                  cells.current[cell] = element;
                }}
                onClick={() => place(cell)}
                onFocus={() => setFocus(cell)}
                onKeyDown={(event) => onKey(event, cell)}
                className={free ? 'cursor-pointer focus:outline-none' : 'focus:outline-none'}
              >
                <polygon
                  points={hexPoints(x, y, R - 0.5)}
                  fill={value === -1 ? '#f1f5f9' : value === 0 ? RED : BLUE}
                  stroke={cell === focus ? '#0f172a' : '#94a3b8'}
                  strokeWidth={cell === focus ? 2.5 : 1}
                />
                {chain.has(cell) && <circle cx={x} cy={y} r={R / 3} fill="#fde047" />}
                {view.last === cell && !chain.has(cell) && <circle cx={x} cy={y} r={R / 5} fill="#ffffff" />}
              </g>
            );
          })}
        </svg>
      </div>
      <LiveRegion message={message} />
    </div>
  );
}
