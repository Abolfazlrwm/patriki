import { useBoardMotion } from '@patriki/ui';
/**
 * Hearts renderer: the viewer sits at the bottom, the other three players left, top and right.
 * The current trick is shown in the middle, with the scoreboard beside it. During the pass phase
 * the viewer selects three cards and confirms; afterwards the received cards are marked. Hands are
 * only shown to their owner (the hand-over screen protects local games).
 */
import { useState } from 'react';
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { cardRank, cardSuit, rankLabel, SUITS } from '@patriki/game-sdk';
import { Button, cx, LiveRegion, PlayingCard } from '@patriki/ui';
import type { HeartsAction, HeartsEvent, HeartsView, Play } from '../engine/rules.js';

export type HeartsBoardProps = GameRendererProps<HeartsView, HeartsAction, HeartsEvent>;

const DIRECTION_KEYS = [
  'hearts.pass.hold',
  'hearts.pass.left',
  'hearts.pass.across',
  'hearts.pass.right',
] as const;

export function HeartsBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  recent,
  pendingActionId,
  reducedMotion,
}: HeartsBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'card.played') paint.effect(`hearts-trick-${event.data.seat}`, 'deal');
    if (event.type === 'hand.scored' || event.type === 'trick.won') paint.effect('hearts-scores', 'score');
    if (event.type === 'cards.exchanged') paint.ring('hearts-table', 'gentle');
  });
  const [chosen, setChosen] = useState<readonly number[]>([]);
  const enabled = canAct && pendingActionId === null && !view.over;
  const me = view.seat ?? 0;
  const name = (seat: number) => players.find((player) => player.seat === seat)?.displayName ?? '';
  const cardName = (card: number) =>
    t('card.name', { rank: t(`card.rank.${cardRank(card)}`), suit: t(`card.suit.${cardSuit(card)}`) });
  const passing = view.phase === 'pass' && view.seat !== null && view.myPass === null;
  const selected = chosen.filter((card) => view.hand.includes(card));
  const legal = new Set(enabled && view.phase === 'play' ? view.legal : []);
  const received = new Set(view.received);
  const toggle = (card: number) => {
    if (passing && enabled) {
      setChosen(
        selected.includes(card)
          ? selected.filter((c) => c !== card)
          : selected.length < 3
            ? [...selected, card]
            : selected,
      );
    } else if (legal.has(card)) dispatch({ type: 'play', card });
  };
  // Positions relative to the viewer: 1 = left, 2 = top, 3 = right.
  const at = (offset: number) => (me + offset) % 4;
  const showTrick: readonly Play[] = view.trick.length > 0 ? view.trick : (view.lastTrick?.plays ?? []);
  const trickCard = (seat: number) => showTrick.find((p) => p.seat === seat)?.card;
  const last = recent.at(-1)?.events.at(-1);
  const message =
    last?.type === 'card.played'
      ? t('hearts.announce.played', { player: name(last.data.seat), card: cardName(last.data.card) })
      : last?.type === 'trick.won'
        ? t('hearts.announce.trick', { player: name(last.data.seat), points: last.data.points })
        : last?.type === 'cards.exchanged'
          ? t('hearts.announce.exchanged')
          : '';
  const slot = (seat: number, className: string) => {
    const card = trickCard(seat);
    return (
      <div className={cx('flex flex-col items-center gap-1', className)}>
        <span
          className={cx(
            'rounded-full px-3 py-0.5 text-xs font-semibold',
            view.turn === seat && view.phase === 'play' && !view.over
              ? 'bg-primary text-primary-foreground'
              : 'bg-surface-raised',
          )}
        >
          {t('hearts.seat', { player: name(seat), count: view.handSizes[seat] ?? 0 })}
        </span>
        {card === undefined ? (
          <span className="h-24 w-16 rounded-lg border-2 border-dashed border-input" aria-hidden="true" />
        ) : (
          <PlayingCard
            rank={rankLabel(card)}
            suit={SUITS[cardSuit(card)]}
            label={t('hearts.played-by', { player: name(seat), card: cardName(card) })}
            testId={`hearts-trick-${seat}`}
            className={view.trick.length === 0 ? 'opacity-60' : ''}
          />
        )}
      </div>
    );
  };
  return (
    <div ref={motion} data-game-surface="hearts" className="mx-auto w-full max-w-5xl space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <section
          aria-label={t('hearts.table')}
          className="grid grid-cols-3 grid-rows-3 place-items-center gap-2 rounded-2xl bg-emerald-800/90 p-4 text-slate-900"
          data-testid="hearts-table"
        >
          {slot(at(2), 'col-start-2 row-start-1')}
          {slot(at(1), 'col-start-1 row-start-2')}
          <p className="col-start-2 row-start-2 text-center text-sm font-semibold text-white">
            {view.phase === 'pass'
              ? t(DIRECTION_KEYS[view.passOffset] ?? 'hearts.pass.hold')
              : view.trick.length === 0 && view.lastTrick
                ? t('hearts.last-trick', { player: name(view.lastTrick.winner) })
                : view.heartsBroken
                  ? t('hearts.broken')
                  : ''}
          </p>
          {slot(at(3), 'col-start-3 row-start-2')}
          {slot(me, 'col-start-2 row-start-3')}
        </section>
        <table className="h-fit min-w-56 text-sm" data-testid="hearts-scores">
          <caption className="pb-2 text-start font-semibold">
            {t('hearts.scoreboard', { hand: view.handNo + (view.over ? 0 : 1), target: view.target })}
          </caption>
          <thead>
            <tr className="text-muted-foreground">
              <th scope="col" className="text-start font-medium">
                {t('hearts.player')}
              </th>
              <th scope="col" className="px-2 font-medium">
                {t('hearts.this-hand')}
              </th>
              <th scope="col" className="font-medium">
                {t('hearts.total')}
              </th>
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2, 3].map((seat) => (
              <tr key={seat} className="border-t border-border">
                <th scope="row" className="py-1 text-start font-semibold">
                  {name(seat)}
                </th>
                <td className="px-2 text-center">{t('hearts.points', { points: view.taken[seat] ?? 0 })}</td>
                <td className="text-center font-bold">
                  {t('hearts.points', { points: view.scores[seat] ?? 0 })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {view.seat !== null && view.hand.length > 0 && (
        <section aria-label={t('hearts.your-hand')} className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">{t('hearts.your-hand')}</h2>
            {passing && (
              <>
                <span className="text-sm text-muted-foreground">
                  {t('hearts.choose-three', { count: selected.length })}
                </span>
                <Button
                  disabled={!enabled || selected.length !== 3}
                  onClick={() => {
                    dispatch({ type: 'pass', cards: selected });
                    setChosen([]);
                  }}
                  data-testid="hearts-pass"
                >
                  {t('hearts.confirm-pass')}
                </Button>
              </>
            )}
            {view.phase === 'pass' && view.myPass !== null && (
              <span className="text-sm text-muted-foreground">{t('hearts.waiting-pass')}</span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-2" dir="ltr">
            {view.hand.map((card) => (
              <PlayingCard
                key={card}
                rank={rankLabel(card)}
                suit={SUITS[cardSuit(card)]}
                label={
                  received.has(card) ? t('hearts.received-card', { card: cardName(card) }) : cardName(card)
                }
                selected={selected.includes(card) || view.myPass?.includes(card) === true}
                playable={legal.has(card)}
                disabled={passing ? !enabled : !legal.has(card)}
                onClick={() => toggle(card)}
                className={
                  received.has(card) && view.trick.length + view.tricks.length < 2
                    ? 'ring-2 ring-sky-400'
                    : ''
                }
                testId={`hearts-card-${card}`}
              />
            ))}
          </div>
        </section>
      )}
      <LiveRegion message={message} />
    </div>
  );
}
