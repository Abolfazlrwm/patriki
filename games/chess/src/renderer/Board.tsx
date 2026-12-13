import { useBoardMotion, gridKey } from '@patriki/ui';
/**
 * Chess renderer: an 8×8 board (flipped for black), Unicode piece glyphs with spoken names, legal
 * destinations highlighted from the engine's legal-move list, a promotion picker and the move list.
 * The renderer never decides legality; it only offers moves the engine listed.
 */
import { useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, GridBoard, LiveRegion } from '@patriki/ui';
import type { ChessAction, ChessEvent, ChessView, Promotion } from '../engine/rules.js';

export type ChessBoardProps = GameRendererProps<ChessView, ChessAction, ChessEvent>;

const GLYPH: Readonly<Record<number, string>> = {
  1: '♙',
  2: '♘',
  3: '♗',
  4: '♖',
  5: '♕',
  6: '♔',
  9: '♟',
  10: '♞',
  11: '♝',
  12: '♜',
  13: '♛',
  14: '♚',
};
const square = (cell: number) => `${String.fromCharCode(97 + (cell % 8))}${8 - Math.floor(cell / 8)}`;
const PROMOTIONS: readonly Promotion[] = ['q', 'r', 'b', 'n'];

export function ChessBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  seat,
  recent,
  pendingActionId,
  reducedMotion,
}: ChessBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    const key = (cell: number) => gridKey('chess', cell, 8, seat === 1);
    // After a move the side to move is the one that may be in check or mated.
    const threatened = key(view.board.indexOf(view.turn === 0 ? 6 : 14));
    if (event.type === 'piece.moved') {
      const { from, to } = event.data;
      paint.travel([key(from)], key(to));
      // Castling: the king steps two files and its rook crosses to the square beside it.
      const piece = view.board[to] ?? 0;
      if ((piece === 6 || piece === 14) && Math.abs(to - from) === 2) {
        if (to > from) paint.travel([key(to + 1)], key(to - 1));
        else paint.travel([key(to - 2)], key(to + 1));
      }
      if (event.data.capture) {
        paint.ring(key(to), 'impact');
        paint.burst(key(to), 90);
      }
      if (event.data.check) paint.ring(threatened, 'impact', 150);
    }
    if (event.type === 'game.over' && event.data.ending === 'checkmate') {
      paint.ring(threatened, 'prize', 220);
      paint.burst(threatened, 300);
    }
  });
  const [from, setFrom] = useState<number | null>(null);
  const [promotion, setPromotion] = useState<{ from: number; to: number } | null>(null);
  const flip = seat === 1;
  const enabled = canAct && pendingActionId === null;
  const toCell = (row: number, column: number) => (flip ? (7 - row) * 8 + (7 - column) : row * 8 + column);
  const origins = new Set(enabled ? view.legal.map(([f]) => f) : []);
  const targets = new Set(
    enabled && from !== null ? view.legal.filter(([f]) => f === from).map(([, to]) => to) : [],
  );
  const king = view.board.indexOf(view.turn === 0 ? 6 : 14);
  const last = new Set(view.lastMove ?? []);

  const activate = (cell: number) => {
    if (from !== null && targets.has(cell)) {
      const promotes = view.legal.some(([f, to, promo]) => f === from && to === cell && promo !== 0);
      if (promotes) setPromotion({ from, to: cell });
      else dispatch({ type: 'move', from, to: cell });
      setFrom(null);
      return;
    }
    setFrom(origins.has(cell) && cell !== from ? cell : null);
  };

  const name = (s: number) => players.find((player) => player.seat === s)?.displayName ?? '';
  const moved = recent.at(-1)?.events.find((event) => event.type === 'piece.moved');
  const message =
    moved && moved.type === 'piece.moved'
      ? `${t('chess.announce', { player: name(moved.data.seat), move: moved.data.notation })}${moved.data.check ? ` ${t('chess.check')}` : ''}`
      : '';

  return (
    <div
      ref={motion}
      data-game-surface="chess"
      className="mx-auto grid w-full max-w-4xl gap-4 md:grid-cols-[minmax(0,1fr)_12rem]"
    >
      <div className="mx-auto w-full max-w-[min(92vw,36rem,calc(100dvh_-_20rem))] space-y-2">
        <p className="text-sm text-muted-foreground">
          {view.inCheck && !view.ending ? t('chess.check') : t('chess.help')}
        </p>
        <GridBoard
          rows={8}
          columns={8}
          label={t('chess.board.label')}
          testId="chess"
          className="gap-0 overflow-hidden rounded-ui border-4 border-[#3c2a17]"
          selected={
            from === null
              ? null
              : flip
                ? [7 - Math.floor(from / 8), 7 - (from % 8)]
                : [Math.floor(from / 8), from % 8]
          }
          cellLabel={(row, column) => {
            const cell = toCell(row, column);
            const piece = view.board[cell] ?? 0;
            if (targets.has(cell) && piece === 0) return t('chess.cell.target', { square: square(cell) });
            return t('chess.cell', {
              square: square(cell),
              content: piece === 0 ? t('chess.cell.empty') : t(`chess.piece.${piece}`),
            });
          }}
          isEnabled={(row, column) => {
            const cell = toCell(row, column);
            return origins.has(cell) || targets.has(cell);
          }}
          onActivate={(row, column) => activate(toCell(row, column))}
          cellClassName={(row, column) => {
            const cell = toCell(row, column);
            const light = (Math.floor(cell / 8) + (cell % 8)) % 2 === 0;
            return [
              'rounded-none text-[min(7vw,2.6rem)] leading-none',
              light ? 'bg-[#efdab5]' : 'bg-[#b07d4f]',
              last.has(cell) ? 'shadow-[inset_0_0_0_4px_var(--disc-0)]' : '',
              targets.has(cell) ? 'shadow-[inset_0_0_0_4px_var(--primary)]' : '',
              view.inCheck && cell === king ? 'bg-[var(--disc-1)]' : '',
            ].join(' ');
          }}
          renderCell={(row, column) => {
            const piece = view.board[toCell(row, column)] ?? 0;
            return piece === 0 ? null : (
              <span
                aria-hidden="true"
                className={
                  piece < 8 ? 'text-white [text-shadow:0_0_2px_#000,0_0_2px_#000]' : 'text-[#121526]'
                }
              >
                {GLYPH[piece]}
              </span>
            );
          }}
        />
        {promotion && (
          <div
            role="dialog"
            aria-label={t('chess.promote')}
            className="flex flex-wrap items-center gap-2 rounded-ui bg-surface-raised p-3"
          >
            <span className="font-semibold">{t('chess.promote')}</span>
            {PROMOTIONS.map((piece) => (
              <Button
                key={piece}
                data-testid={`chess-promote-${piece}`}
                onClick={() => {
                  dispatch({ type: 'move', from: promotion.from, to: promotion.to, promotion: piece });
                  setPromotion(null);
                }}
              >
                {t(`chess.promote.${piece}`)}
              </Button>
            ))}
            <Button variant="ghost" onClick={() => setPromotion(null)}>
              {t('chess.cancel')}
            </Button>
          </div>
        )}
      </div>
      <section
        aria-label={t('chess.moves')}
        className="max-h-64 overflow-auto rounded-ui bg-surface-raised p-3 md:max-h-[32rem]"
      >
        <h2 className="mb-2 font-bold">{t('chess.moves')}</h2>
        <ol dir="ltr" className="grid grid-cols-[2rem_1fr_1fr] gap-x-2 font-mono text-sm">
          {Array.from({ length: Math.ceil(view.moves.length / 2) }, (_, index) => (
            <li key={index} className="contents">
              <span className="text-muted-foreground">{index + 1}.</span>
              <span>{view.moves[index * 2]}</span>
              <span>{view.moves[index * 2 + 1] ?? ''}</span>
            </li>
          ))}
        </ol>
      </section>
      <LiveRegion message={message} />
    </div>
  );
}
