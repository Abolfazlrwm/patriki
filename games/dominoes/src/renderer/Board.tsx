import { useBoardMotion } from '@patriki/ui';
/**
 * Dominoes renderer: the line of play (left to right in both languages, scrollable), the
 * opponent's tile count, the boneyard and your hand. Selecting a tile that fits both ends asks for
 * the end. Pips are drawn as dots and also spoken as numbers.
 */
import { useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, cx, LiveRegion } from '@patriki/ui';
import {
  TILES,
  type DominoesAction,
  type DominoesEvent,
  type DominoesView,
  type End,
} from '../engine/rules.js';

export type DominoesBoardProps = GameRendererProps<DominoesView, DominoesAction, DominoesEvent>;

const DOTS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  0: [],
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [0, 2],
    [2, 0],
    [2, 2],
  ],
  5: [
    [0, 0],
    [0, 2],
    [1, 1],
    [2, 0],
    [2, 2],
  ],
  6: [
    [0, 0],
    [0, 2],
    [1, 0],
    [1, 2],
    [2, 0],
    [2, 2],
  ],
};

function Half({ value, x }: { readonly value: number; readonly x: number }) {
  return (
    <g>
      {(DOTS[value] ?? []).map(([row, column], index) => (
        <circle key={index} cx={x + 10 + column * 10} cy={10 + row * 10} r={3.2} fill="currentColor" />
      ))}
    </g>
  );
}

export function Tile({
  left,
  right,
  className,
}: {
  readonly left: number;
  readonly right: number;
  readonly className?: string;
}) {
  return (
    <svg
      viewBox="0 0 80 40"
      className={cx(
        'h-10 w-20 shrink-0 rounded-md border-2 border-[#121526] bg-[#f6f0e2] text-[#121526]',
        className,
      )}
      aria-hidden="true"
    >
      <Half value={left} x={0} />
      <line x1="40" y1="4" x2="40" y2="36" stroke="currentColor" strokeWidth="2" />
      <Half value={right} x={40} />
    </svg>
  );
}

export function DominoesBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  seat,
  recent,
  pendingActionId,
  reducedMotion,
}: DominoesBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    // The tile that was just laid drops onto its end of the line; a draw taps the boneyard count.
    if (event.type === 'tile.played') paint.effect(`dominoes-placed-${event.data.tile}`, 'settle');
    if (event.type === 'tile.drawn') {
      paint.effect('dominoes-boneyard', 'score');
      paint.ring('dominoes-boneyard', 'gentle');
    }
  });
  const [choosing, setChoosing] = useState<number | null>(null);
  const me = seat === 1 ? 1 : 0;
  const enabled = canAct && pendingActionId === null;
  const name = (s: number) => players.find((player) => player.seat === s)?.displayName ?? '';
  const label = (tile: number) => t('dominoes.tile', { a: TILES[tile]?.[0] ?? 0, b: TILES[tile]?.[1] ?? 0 });
  const fitsTile = (tile: number): End[] => {
    if (!view.ends) return tile === view.lead ? ['left'] : [];
    const [a, b] = TILES[tile] ?? [-1, -1];
    const result: End[] = [];
    if (a === view.ends[0] || b === view.ends[0]) result.push('left');
    if (a === view.ends[1] || b === view.ends[1]) result.push('right');
    return result;
  };
  const anyFit = view.hand.some((tile) => fitsTile(tile).length > 0);
  const select = (tile: number) => {
    const ends = fitsTile(tile);
    if (ends.length === 1) dispatch({ type: 'play', tile, end: ends[0] ?? 'left' });
    else if (ends.length === 2) setChoosing(tile);
  };
  const event = recent.at(-1)?.events[0];
  let message = '';
  if (event?.type === 'tile.played')
    message = t('dominoes.announce.play', { player: name(event.data.seat), tile: label(event.data.tile) });
  if (event?.type === 'tile.drawn') message = t('dominoes.announce.draw', { player: name(event.data.seat) });
  if (event?.type === 'turn.passed') message = t('dominoes.announce.pass', { player: name(event.data.seat) });
  const opponent = me === 0 ? 1 : 0;
  return (
    <div ref={motion} data-game-surface="dominoes" className="mx-auto w-full max-w-4xl space-y-4">
      <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
        <span data-testid="dominoes-opponent">
          {t('dominoes.opponent', { player: name(opponent), count: view.handSizes[opponent] })}
        </span>
        <span data-testid="dominoes-boneyard">{t('dominoes.boneyard', { count: view.boneyard })}</span>
      </div>
      <section aria-label={t('dominoes.line')} className="rounded-ui bg-[#0b5e3a] p-3">
        <ol
          dir="ltr"
          className="flex min-h-12 items-center gap-1 overflow-x-auto pb-1"
          data-testid="dominoes-line"
        >
          {view.line.length === 0 && view.lead !== null && (
            <li className="text-white">{t('dominoes.line.empty', { lead: label(view.lead) })}</li>
          )}
          {view.line.map((placed) => (
            <li
              key={placed.tile}
              data-motion={`dominoes-placed-${placed.tile}`}
              aria-label={t('dominoes.tile', { a: placed.left, b: placed.right })}
            >
              <Tile left={placed.left} right={placed.right} />
            </li>
          ))}
        </ol>
      </section>
      {view.revealed && (
        <div className="grid gap-2 md:grid-cols-2">
          {([0, 1] as const).map((s) => (
            <div key={s} className="flex flex-wrap items-center gap-1">
              <span className="me-2 font-semibold">{name(s)}</span>
              {view.revealed?.[s].map((tile) => (
                <Tile key={tile} left={TILES[tile]?.[0] ?? 0} right={TILES[tile]?.[1] ?? 0} />
              ))}
            </div>
          ))}
        </div>
      )}
      {!view.revealed && (
        <section aria-label={t('dominoes.hand')} className="space-y-2">
          <h2 className="font-bold">{t('dominoes.hand')}</h2>
          <ul className="flex flex-wrap gap-2">
            {view.hand.map((tile) => {
              const ends = fitsTile(tile);
              const can = enabled && ends.length > 0;
              const [a, b] = TILES[tile] ?? [0, 0];
              return (
                <li key={tile}>
                  <button
                    type="button"
                    data-testid={`dominoes-tile-${tile}`}
                    aria-label={
                      view.lead === tile && !view.ends
                        ? t('dominoes.play.lead', { tile: label(tile) })
                        : label(tile)
                    }
                    aria-disabled={!can}
                    onClick={() => {
                      if (can) select(tile);
                    }}
                    className={cx(
                      'rounded-md transition',
                      can
                        ? 'cursor-pointer hover:-translate-y-1 ring-2 ring-primary'
                        : 'cursor-default opacity-60',
                    )}
                  >
                    <Tile left={a} right={b} />
                  </button>
                </li>
              );
            })}
          </ul>
          {choosing !== null && view.ends && (
            <div
              role="dialog"
              aria-label={t('dominoes.choose-end', { tile: label(choosing) })}
              className="flex flex-wrap items-center gap-2 rounded-ui bg-surface-raised p-3"
            >
              <Button
                onClick={() => {
                  dispatch({ type: 'play', tile: choosing, end: 'left' });
                  setChoosing(null);
                }}
              >
                {t('dominoes.play.left', { tile: label(choosing), value: view.ends[0] })}
              </Button>
              <Button
                onClick={() => {
                  dispatch({ type: 'play', tile: choosing, end: 'right' });
                  setChoosing(null);
                }}
              >
                {t('dominoes.play.right', { tile: label(choosing), value: view.ends[1] })}
              </Button>
            </div>
          )}
          {enabled && !anyFit && (
            <Button
              data-testid="dominoes-draw-or-pass"
              onClick={() => dispatch(view.boneyard > 0 ? { type: 'draw' } : { type: 'pass' })}
            >
              {view.boneyard > 0 ? t('dominoes.draw') : t('dominoes.pass')}
            </Button>
          )}
        </section>
      )}
      <LiveRegion message={message} />
    </div>
  );
}
