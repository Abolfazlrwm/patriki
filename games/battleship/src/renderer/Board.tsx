import { useBoardMotion, gridKey } from '@patriki/ui';
/**
 * Battleship renderer: your own grid (your ships and the shots you received) and the enemy grid
 * (your shots, sunk enemy ships). Coordinates use letters A–J and numbers 1–10 in both languages.
 * Hits, misses and sunk ships differ by symbol as well as color.
 */
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, GridBoard, LiveRegion } from '@patriki/ui';
import {
  FLEET,
  SIZE,
  type BattleshipAction,
  type BattleshipEvent,
  type BattleshipView,
} from '../engine/rules.js';

export type BattleshipBoardProps = GameRendererProps<BattleshipView, BattleshipAction, BattleshipEvent>;

const coordinate = (cell: number) =>
  `${String.fromCharCode(65 + (cell % SIZE))}${Math.floor(cell / SIZE) + 1}`;

export function BattleshipBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  seat,
  recent,
  pendingActionId,
  reducedMotion,
}: BattleshipBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'shot.fired') {
      const board = event.data.seat === seat ? 'battleship-target' : 'battleship-own';
      const key = (cell: number) => gridKey(board, cell, 10);
      // A miss is a quiet splash; a hit flashes and scatters; a sunk ship is outlined end to end.
      paint.ring(key(event.data.cell), event.data.hit ? 'impact' : 'gentle');
      if (event.data.hit) paint.burst(key(event.data.cell), 60);
      if (event.data.sunk !== null) {
        const victim = event.data.seat === 0 ? 1 : 0;
        const ship = view.sunk[victim].find((sunk) => sunk.cells.includes(event.data.cell));
        ship?.cells.forEach((cell, index) => paint.ring(key(cell), 'prize', 160 + index * 55));
      }
    } else if (event.type === 'fleet.shuffled') paint.ring('battleship-own', 'gentle');
  });
  const me = seat === 1 ? 1 : 0;
  const enemy = me === 0 ? 1 : 0;
  const enabled = canAct && pendingActionId === null;
  const name = (s: number) => players.find((player) => player.seat === s)?.displayName ?? '';
  const ownCells = new Set(view.ownShips.flatMap((ship) => ship.cells));
  const enemySunk = new Set(view.sunk[enemy].flatMap((ship) => ship.cells));
  const ownMarks = view.grids[me];
  const targetMarks = view.grids[enemy];
  const afloat = (s: 0 | 1) => FLEET.length - view.sunk[s].length;

  const shot = recent.at(-1)?.events.find((event) => event.type === 'shot.fired');
  let message = '';
  if (shot && shot.type === 'shot.fired') {
    message = t(shot.data.hit ? 'battleship.announce.hit' : 'battleship.announce.miss', {
      player: name(shot.data.seat),
      coordinate: coordinate(shot.data.cell),
    });
    if (shot.data.sunk)
      message += ` ${t('battleship.announce.sunk', { player: name(shot.data.seat), size: shot.data.sunk })}`;
  }

  const glyph = (mark: string | undefined, ship: boolean, sunk: boolean) => {
    if (sunk)
      return (
        <span aria-hidden="true" className="text-xl font-black">
          ✕
        </span>
      );
    if (mark === 'hit')
      return <span aria-hidden="true" className="size-3/5 rounded-full bg-[var(--disc-1)]" />;
    if (mark === 'miss') return <span aria-hidden="true" className="size-1/4 rounded-full bg-white/80" />;
    return ship ? <span aria-hidden="true" className="size-full rounded-sm bg-[#5f6b7a]" /> : null;
  };

  const ownGrid = (
    <section data-motion="battleship-own" className="space-y-2">
      <h2 className="font-bold">{t('battleship.own.title')}</h2>
      <GridBoard
        rows={SIZE}
        columns={SIZE}
        label={t('battleship.grid.own')}
        testId="battleship-own"
        className="gap-px rounded-ui bg-[#123a63] p-1"
        cellLabel={(row, column) => {
          const cell = row * SIZE + column;
          const mark = ownMarks[String(cell)];
          const content = mark
            ? t(`battleship.cell.${mark}`)
            : ownCells.has(cell)
              ? t('battleship.cell.ship')
              : t('battleship.cell.water');
          return t('battleship.cell', { coordinate: coordinate(cell), content });
        }}
        isEnabled={() => false}
        onActivate={() => undefined}
        cellClassName={() => 'bg-[#1d5d99]'}
        renderCell={(row, column) => {
          const cell = row * SIZE + column;
          return glyph(ownMarks[String(cell)], ownCells.has(cell), false);
        }}
      />
      <p className="text-sm">{t('battleship.fleet.status', { player: name(me), afloat: afloat(me) })}</p>
    </section>
  );

  if (view.phase === 'placement') {
    const locked = view.ready[me];
    return (
      <div ref={motion} data-game-surface="battleship" className="mx-auto w-full max-w-md space-y-3">
        {ownGrid}
        {locked ? (
          <p role="status">{t('battleship.waiting')}</p>
        ) : (
          <div className="space-y-2">
            <p className="text-muted-foreground">{t('battleship.placement.help')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                data-testid="battleship-shuffle"
                disabled={!enabled || view.shufflesLeft === 0}
                onClick={() => dispatch({ type: 'shuffle' })}
              >
                {t('battleship.shuffle', { left: view.shufflesLeft })}
              </Button>
              <Button
                data-testid="battleship-ready"
                disabled={!enabled}
                onClick={() => dispatch({ type: 'ready' })}
              >
                {t('battleship.ready')}
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={motion}
      data-game-surface="battleship"
      className="mx-auto grid w-full max-w-4xl gap-6 md:grid-cols-2"
    >
      <section className="space-y-2">
        <h2 className="font-bold">{t('battleship.target.title')}</h2>
        <GridBoard
          rows={SIZE}
          columns={SIZE}
          label={t('battleship.grid.target')}
          testId="battleship-target"
          className="gap-px rounded-ui bg-[#123a63] p-1"
          cellLabel={(row, column) => {
            const cell = row * SIZE + column;
            const mark = targetMarks[String(cell)];
            if (!mark)
              return enabled
                ? t('battleship.cell.fire', { coordinate: coordinate(cell) })
                : t('battleship.cell', { coordinate: coordinate(cell), content: t('battleship.cell.water') });
            return t('battleship.cell', {
              coordinate: coordinate(cell),
              content: enemySunk.has(cell) ? t('battleship.cell.sunk') : t(`battleship.cell.${mark}`),
            });
          }}
          isEnabled={(row, column) =>
            enabled && view.phase === 'battle' && !targetMarks[String(row * SIZE + column)]
          }
          onActivate={(row, column) => dispatch({ type: 'fire', cell: row * SIZE + column })}
          cellClassName={(row, column) =>
            view.lastShot?.seat === me && view.lastShot.cell === row * SIZE + column
              ? 'bg-[#2f7cc4] ring-2 ring-accent'
              : 'bg-[#1d5d99]'
          }
          renderCell={(row, column) => {
            const cell = row * SIZE + column;
            return glyph(targetMarks[String(cell)], false, enemySunk.has(cell));
          }}
        />
        <p className="text-sm">
          {t('battleship.fleet.status', { player: name(enemy), afloat: afloat(enemy) })}
        </p>
      </section>
      {ownGrid}
      <LiveRegion message={message} />
    </div>
  );
}
