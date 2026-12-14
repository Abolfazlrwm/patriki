import { useBoardMotion } from '@patriki/ui';
/**
 * Crazy Eights renderer: the other players (card backs and counts), the stock and the discard pile
 * with the active suit, and the viewer's hand. Playable cards are outlined; choosing an eight opens
 * a suit picker. Hands are only shown to their owner (the hand-over screen protects local games).
 */
import { useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { cardRank, cardSuit, rankLabel, SUITS } from '@patriki/game-sdk';
import { Button, cx, LiveRegion, PlayingCard } from '@patriki/ui';
import {
  EIGHT,
  type CrazyEightsAction,
  type CrazyEightsEvent,
  type CrazyEightsView,
} from '../engine/rules.js';

export type CrazyEightsBoardProps = GameRendererProps<CrazyEightsView, CrazyEightsAction, CrazyEightsEvent>;

const SYMBOLS = ['♣', '♦', '♥', '♠'] as const;

export function CrazyEightsBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  reducedMotion,
}: CrazyEightsBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'card.played') paint.effect('crazy-eights-top', 'deal');
    if (event.type === 'card.drawn') paint.effect('crazy-eights-stock', 'flip');
  });
  const [eight, setEight] = useState<number | null>(null);
  const enabled = canAct && pendingActionId === null && !view.over;
  const name = (seat: number) => players.find((player) => player.seat === seat)?.displayName ?? '';
  const cardName = (card: number) =>
    t('card.name', { rank: t(`card.rank.${cardRank(card)}`), suit: t(`card.suit.${cardSuit(card)}`) });
  const playable = new Set(enabled ? view.playable : []);
  const choose = (card: number) => {
    if (!playable.has(card)) return;
    if (cardRank(card) === EIGHT) setEight(card);
    else dispatch({ type: 'play', card });
  };
  const last = recent.at(-1)?.events[0];
  const message =
    last?.type === 'card.played'
      ? t('crazy-eights.announce.played', { player: name(last.data.seat), card: cardName(last.data.card) })
      : last?.type === 'card.drawn'
        ? t('crazy-eights.announce.drew', { player: name(last.data.seat) })
        : last?.type === 'turn.passed'
          ? t('crazy-eights.announce.passed', { player: name(last.data.seat) })
          : '';
  const others = Array.from({ length: view.players }, (_, seat) => seat).filter((seat) => seat !== view.seat);
  const handFor = (seat: number) => (view.revealed ? (view.revealed[seat] ?? []) : null);
  return (
    <div ref={motion} data-game-surface="crazy-eights" className="mx-auto w-full max-w-4xl space-y-5">
      <ul className="flex flex-wrap justify-center gap-4" aria-label={t('crazy-eights.opponents')}>
        {others.map((seat) => {
          const shown = handFor(seat);
          return (
            <li
              key={seat}
              className={cx(
                'min-w-40 rounded-xl border p-3',
                view.turn === seat && !view.over
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-surface',
              )}
              data-testid={`crazy-eights-seat-${seat}`}
            >
              <p className="mb-2 text-sm font-semibold">
                {t('crazy-eights.seat', { player: name(seat), count: view.handSizes[seat] ?? 0 })}
              </p>
              <div className="flex flex-wrap gap-1" dir="ltr">
                {shown
                  ? shown.map((card) => (
                      <PlayingCard
                        key={card}
                        size="sm"
                        rank={rankLabel(card)}
                        suit={SUITS[cardSuit(card)]}
                        label={cardName(card)}
                      />
                    ))
                  : Array.from({ length: Math.min(view.handSizes[seat] ?? 0, 8) }, (_, index) => (
                      <PlayingCard
                        key={index}
                        size="sm"
                        faceDown
                        label={t('card.faceDown')}
                        className={index > 0 ? '-ms-8' : ''}
                      />
                    ))}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-center gap-6">
        <div className="flex flex-col items-center gap-1">
          {view.stock > 0 ? (
            <PlayingCard
              faceDown
              label={t('crazy-eights.stock', { count: view.stock })}
              onClick={view.canDraw && enabled ? () => dispatch({ type: 'draw' }) : undefined}
              playable={view.canDraw && enabled}
              testId="crazy-eights-stock"
            />
          ) : (
            <span className="flex h-24 w-16 items-center justify-center rounded-lg border-2 border-dashed border-input" />
          )}
          <span className="text-xs text-muted-foreground">
            {t('crazy-eights.stock', { count: view.stock })}
          </span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <PlayingCard
            rank={rankLabel(view.top)}
            suit={SUITS[cardSuit(view.top)]}
            label={t('crazy-eights.top', { card: cardName(view.top) })}
            testId="crazy-eights-top"
          />
          <span className="text-xs text-muted-foreground">{t('crazy-eights.discard')}</span>
        </div>
        <p
          className={cx(
            'rounded-full border px-4 py-2 text-lg font-bold',
            view.suit === 1 || view.suit === 2 ? 'text-red-700' : 'text-foreground',
          )}
          data-testid="crazy-eights-suit"
        >
          <span aria-hidden="true">{SYMBOLS[view.suit]} </span>
          {t('crazy-eights.active-suit', { suit: t(`crazy-eights.suit.${view.suit}`) })}
        </p>
      </div>

      {eight !== null && enabled && (
        <div
          role="group"
          aria-label={t('crazy-eights.choose-suit')}
          className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-primary bg-surface p-3"
        >
          <span className="font-semibold">{t('crazy-eights.choose-suit')}</span>
          {([0, 1, 2, 3] as const).map((suit) => (
            <Button
              key={suit}
              variant="secondary"
              onClick={() => {
                setEight(null);
                dispatch({ type: 'play', card: eight, suit });
              }}
              data-testid={`crazy-eights-suit-${suit}`}
            >
              <span aria-hidden="true" className={suit === 1 || suit === 2 ? 'text-red-700' : ''}>
                {SYMBOLS[suit]}
              </span>
              {t(`crazy-eights.suit.${suit}`)}
            </Button>
          ))}
          <Button variant="ghost" onClick={() => setEight(null)}>
            {t('crazy-eights.cancel')}
          </Button>
        </div>
      )}

      {view.seat !== null && (
        <section aria-label={t('crazy-eights.your-hand')} className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">{t('crazy-eights.your-hand')}</h2>
            {view.canPass && enabled && (
              <Button
                variant="secondary"
                onClick={() => dispatch({ type: 'pass' })}
                data-testid="crazy-eights-pass"
              >
                {t('crazy-eights.pass')}
              </Button>
            )}
            {view.canDraw && enabled && (
              <Button
                variant="secondary"
                onClick={() => dispatch({ type: 'draw' })}
                data-testid="crazy-eights-draw"
              >
                {t('crazy-eights.draw')}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2 pt-2" dir="ltr">
            {[...view.hand]
              .sort((a, b) => a - b)
              .map((card) => (
                <PlayingCard
                  key={card}
                  rank={rankLabel(card)}
                  suit={SUITS[cardSuit(card)]}
                  label={cardName(card)}
                  playable={playable.has(card)}
                  selected={eight === card}
                  disabled={!playable.has(card)}
                  onClick={() => choose(card)}
                  testId={`crazy-eights-card-${card}`}
                />
              ))}
          </div>
        </section>
      )}
      <LiveRegion message={message} />
    </div>
  );
}
