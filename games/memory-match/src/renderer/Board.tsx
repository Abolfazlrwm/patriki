import { useBoardMotion } from '@patriki/ui';
/**
 * Memory Match renderer: a grid of cards (each a button with a spoken description). After a miss
 * the two cards stay visible for a moment, then turn back automatically (or press Continue).
 * Card faces are emoji, drawn by the system font; found cards show the finder's colour.
 */
import { useEffect } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { Button, cx, LiveRegion } from '@patriki/ui';
import type { MemoryMatchAction, MemoryMatchEvent, MemoryMatchView } from '../engine/rules.js';

export type MemoryMatchBoardProps = GameRendererProps<MemoryMatchView, MemoryMatchAction, MemoryMatchEvent>;

export const SYMBOLS = [
  '🍎',
  '🐱',
  '🚀',
  '🌙',
  '⚽',
  '🎈',
  '🌵',
  '🐢',
  '🍉',
  '🎲',
  '🦋',
  '🔔',
  '🍄',
  '🐳',
  '🌻',
  '🍩',
  '🎸',
  '⭐',
] as const;
const SEAT_COLORS = ['#0d9488', '#7c3aed', '#ea580c', '#2563eb'] as const;

export function MemoryMatchBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  reducedMotion,
}: MemoryMatchBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'card.flipped') paint.effect(`memory-match-card-${event.data.card}`, 'flip');
    if (event.type === 'pair.found') {
      // Both cards of the pair are face up now: they are the ones showing this symbol.
      view.cards.forEach((card, index) => {
        if (card.symbol !== event.data.symbol) return;
        paint.ring(`memory-match-card-${index}`, 'prize', 150);
        paint.burst(`memory-match-card-${index}`, 190);
      });
      paint.effect(`memory-match-score-${event.data.seat}`, 'score', 150);
    }
    if (event.type === 'pair.missed')
      view.cards.forEach((card, index) => {
        if (card.state === 'up') paint.effect(`memory-match-card-${index}`, 'shake', 220);
      });
  });
  const enabled = canAct && pendingActionId === null;
  const name = (seat: number) => players.find((player) => player.seat === seat)?.displayName ?? '';
  const reviewing = view.phase === 'review' && enabled;
  useEffect(() => {
    if (!reviewing) return;
    const timer = setTimeout(() => dispatch({ type: 'continue' }), reducedMotion ? 1400 : 1100);
    return () => clearTimeout(timer);
  }, [reviewing, dispatch, reducedMotion]);
  const columns = view.pairs === 8 ? 4 : 6;
  const symbolName = (symbol: number) => t(`memory-match.symbol.${symbol}`);
  const events = recent.at(-1)?.events ?? [];
  const found = events.find((event) => event.type === 'pair.found');
  const missed = events.find((event) => event.type === 'pair.missed');
  const flipped = events.find((event) => event.type === 'card.flipped');
  const message =
    found?.type === 'pair.found'
      ? t('memory-match.announce.found', {
          player: name(found.data.seat),
          symbol: symbolName(found.data.symbol),
        })
      : missed?.type === 'pair.missed'
        ? t('memory-match.announce.missed', { player: name(missed.data.seat) })
        : flipped?.type === 'card.flipped'
          ? t('memory-match.announce.flipped', { symbol: symbolName(flipped.data.symbol) })
          : '';
  return (
    <div
      ref={motion}
      data-game-surface="memory-match"
      className={cx('mx-auto w-full space-y-3', view.pairs === 8 ? 'max-w-md' : 'max-w-2xl')}
    >
      <div className="flex flex-wrap gap-3 text-sm font-semibold">
        {view.scores.map((score, seat) => (
          <span key={seat} data-testid={`memory-match-score-${seat}`} className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-full"
              style={{ background: SEAT_COLORS[seat] }}
            />
            {t('memory-match.pairs', { player: name(seat), count: score })}
          </span>
        ))}
        <span className="ms-auto">{t('memory-match.turns', { count: view.turns })}</span>
      </div>
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        role="group"
        aria-label={t('memory-match.board')}
        data-testid="memory-match-board"
      >
        {view.cards.map((card, index) => {
          const open = card.state !== 'down';
          const selectable = enabled && view.phase === 'pick' && card.state === 'down';
          return (
            <button
              key={index}
              type="button"
              data-testid={`memory-match-card-${index}`}
              data-state={card.state}
              aria-disabled={!selectable}
              aria-label={
                open && card.symbol !== null
                  ? t('memory-match.card.open', { number: index + 1, symbol: symbolName(card.symbol) })
                  : t('memory-match.card.down', { number: index + 1 })
              }
              onClick={() => {
                if (selectable) dispatch({ type: 'flip', card: index });
              }}
              className={cx(
                'flex aspect-square items-center justify-center rounded-xl border-2 text-3xl transition-transform sm:text-4xl',
                open
                  ? 'border-[#cbd5e1] bg-[#f8fafc]'
                  : 'border-[#1e3a8a] bg-[repeating-linear-gradient(45deg,#1d4ed8,#1d4ed8_8px,#2563eb_8px,#2563eb_16px)]',
                selectable ? 'cursor-pointer hover:scale-[1.03]' : 'cursor-default',
                card.state === 'found' ? 'opacity-70' : '',
              )}
              style={
                card.owner !== null ? { boxShadow: `inset 0 0 0 4px ${SEAT_COLORS[card.owner]}` } : undefined
              }
            >
              {open && card.symbol !== null ? <span aria-hidden="true">{SYMBOLS[card.symbol]}</span> : null}
            </button>
          );
        })}
      </div>
      {view.phase === 'review' && enabled && (
        <Button onClick={() => dispatch({ type: 'continue' })} data-testid="memory-match-continue">
          {t('memory-match.continue')}
        </Button>
      )}
      <LiveRegion message={message} />
    </div>
  );
}
