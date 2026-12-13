import { useBoardMotion, gridKey } from '@patriki/ui';
/**
 * Quoridor renderer: the 9 × 9 board (shared accessible grid) with walls drawn on top. Choose a
 * mode: move (highlighted squares are reachable), horizontal wall or vertical wall. In a wall mode,
 * the chosen square is the wall's top-left anchor: a horizontal wall runs under it and its right
 * neighbour, a vertical wall runs right of it and the square below.
 */
import { useEffect, useRef, useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { cx, GridBoard, LiveRegion, SegmentedControl } from '@patriki/ui';
import { N, SLOTS, type QuoridorAction, type QuoridorEvent, type QuoridorView } from '../engine/rules.js';

export type QuoridorBoardProps = GameRendererProps<QuoridorView, QuoridorAction, QuoridorEvent>;

type Mode = 'move' | 'h' | 'v';
const PAWN_COLORS = ['#0f766e', '#b45309'] as const;

export function QuoridorBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  direction,
  reducedMotion,
}: QuoridorBoardProps) {
  // Where this device showed the pawns before the newest batch: the square a pawn walks in from.
  const shown = useRef(view.pawns);
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'pawn.moved') {
      const from = shown.current[event.data.seat];
      const to = event.data.to;
      if (from === undefined || from === to) paint.effect(gridKey('quoridor', to, N), 'settle');
      else {
        // Two squares in one move is a jump over the other pawn.
        const leap = Math.abs(Math.floor(from / N) - Math.floor(to / N)) + Math.abs((from % N) - (to % N));
        paint.travel([gridKey('quoridor', from, N)], gridKey('quoridor', to, N), leap > 1);
      }
    }
    if (event.type === 'wall.placed') {
      const wall = `quoridor-wall-${event.data.orientation}-${event.data.slot}`;
      paint.fade(wall);
      paint.ring(wall, 'impact');
    }
  });
  useEffect(() => {
    shown.current = view.pawns;
  }, [view.pawns]);
  const [mode, setMode] = useState<Mode>('move');
  const enabled = canAct && pendingActionId === null && !view.over;
  const name = (seat: number) => players.find((player) => player.seat === seat)?.displayName ?? '';
  const targets = new Set(view.targets);
  const slotOf = (row: number, column: number) =>
    Math.min(row, SLOTS - 1) * SLOTS + Math.min(column, SLOTS - 1);
  const activate = (row: number, column: number) => {
    if (!enabled) return;
    const cell = row * N + column;
    if (mode === 'move') {
      if (targets.has(cell)) dispatch({ type: 'move', to: cell });
    } else dispatch({ type: 'wall', orientation: mode, slot: slotOf(row, column) });
  };
  const label = (row: number, column: number) => {
    const cell = row * N + column;
    const where = t('quoridor.square', { row: row + 1, column: column + 1 });
    const pawn = view.pawns.indexOf(cell);
    if (pawn >= 0) return `${where}: ${t('quoridor.pawn', { player: name(pawn) })}`;
    return targets.has(cell) && mode === 'move' ? `${where}: ${t('quoridor.reachable')}` : where;
  };
  const walls = [
    ...view.h.flatMap((placed, slot) => (placed ? [{ orientation: 'h' as const, slot }] : [])),
    ...view.v.flatMap((placed, slot) => (placed ? [{ orientation: 'v' as const, slot }] : [])),
  ];
  const last = recent.at(-1)?.events[0];
  const message =
    last?.type === 'pawn.moved'
      ? t('quoridor.announce.move', {
          player: name(last.data.seat),
          row: Math.floor(last.data.to / N) + 1,
          column: (last.data.to % N) + 1,
        })
      : last?.type === 'wall.placed'
        ? t('quoridor.announce.wall', { player: name(last.data.seat) })
        : '';
  const pct = (value: number) => `${(value / N) * 100}%`;
  return (
    <div ref={motion} data-game-surface="quoridor" className="mx-auto w-full max-w-xl space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
        {[0, 1].map((seat) => (
          <span key={seat} className="flex items-center gap-1" data-testid={`quoridor-info-${seat}`}>
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-full"
              style={{ background: PAWN_COLORS[seat] }}
            />
            {t('quoridor.info', {
              player: name(seat),
              walls: view.walls[seat] ?? 0,
              steps: view.distances[seat] ?? 0,
            })}
          </span>
        ))}
      </div>
      <SegmentedControl<Mode>
        name="quoridor-mode"
        label={t('quoridor.mode')}
        direction={direction}
        value={mode}
        onChange={setMode}
        options={[
          { value: 'move', label: t('quoridor.mode.move') },
          { value: 'h', label: t('quoridor.mode.h') },
          { value: 'v', label: t('quoridor.mode.v') },
        ]}
      />
      <div className="relative" dir="ltr">
        <GridBoard
          rows={N}
          columns={N}
          label={t('quoridor.board')}
          testId="quoridor"
          className="gap-0 rounded-lg bg-[#7c4a1e] p-0"
          cellLabel={label}
          isEnabled={(row, column) => enabled && (mode !== 'move' || targets.has(row * N + column))}
          onActivate={activate}
          cellClassName={(row, column) =>
            cx(
              'm-[3px] rounded-md',
              targets.has(row * N + column) && mode === 'move' && enabled ? 'bg-[#bbf7d0]' : 'bg-[#e8c9a0]',
            )
          }
          renderCell={(row, column) => {
            const pawn = view.pawns.indexOf(row * N + column);
            return pawn >= 0 ? (
              <span
                aria-hidden="true"
                className="block h-3/5 w-3/5 rounded-full border-2 border-white shadow"
                style={{ background: PAWN_COLORS[pawn] }}
              />
            ) : null;
          }}
        />
        {walls.map(({ orientation, slot }) => {
          const r = Math.floor(slot / SLOTS);
          const c = slot % SLOTS;
          return (
            <span
              key={`${orientation}${slot}`}
              aria-hidden="true"
              data-testid={`quoridor-wall-${orientation}-${slot}`}
              className="pointer-events-none absolute rounded bg-[#1f2937]"
              style={
                orientation === 'h'
                  ? {
                      insetInlineStart: pct(c),
                      top: `calc(${pct(r + 1)} - 4px)`,
                      width: pct(2),
                      height: '8px',
                    }
                  : {
                      insetInlineStart: `calc(${pct(c + 1)} - 4px)`,
                      top: pct(r),
                      height: pct(2),
                      width: '8px',
                    }
              }
            />
          );
        })}
      </div>
      <p className="text-sm text-muted-foreground">{t('quoridor.help')}</p>
      <LiveRegion message={message} />
    </div>
  );
}
