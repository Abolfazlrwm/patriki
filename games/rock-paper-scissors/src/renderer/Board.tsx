import { useBoardMotion } from '@patriki/ui';
/**
 * Rock Paper Scissors renderer: three large choice buttons with icons and names, the score, a
 * reveal of the last round and a history. The opponent's pending choice is never in the view.
 */
import type { GameRendererProps } from '@patriki/game-sdk/react';
import { cx, LiveRegion } from '@patriki/ui';
import type {
  Choice,
  RockPaperScissorsAction,
  RockPaperScissorsEvent,
  RockPaperScissorsView,
} from '../engine/rules.js';

export type RockPaperScissorsBoardProps = GameRendererProps<
  RockPaperScissorsView,
  RockPaperScissorsAction,
  RockPaperScissorsEvent
>;

const ICONS: Readonly<Record<Choice, string>> = { rock: '✊', paper: '✋', scissors: '✌️' };
const CHOICES: readonly Choice[] = ['rock', 'paper', 'scissors'];

export function RockPaperScissorsBoard({
  view,
  canAct,
  dispatch,
  t,
  players,
  seat,
  pendingActionId,
  recent,
  reducedMotion,
}: RockPaperScissorsBoardProps) {
  const motion = useBoardMotion(recent, reducedMotion, (event, paint) => {
    if (event.type === 'round.revealed') {
      paint.effect('rps-last-round', 'flip');
      paint.effect('rps-score', 'score', 75);
    }
  });
  const name = (s: number) => players.find((player) => player.seat === s)?.displayName ?? '';
  const label = (choice: Choice) => t(`rock-paper-scissors.choice.${choice}`);
  const last = view.rounds.at(-1);
  const roundText = (index: number) => {
    const round = view.rounds[index];
    if (!round) return '';
    return t('rock-paper-scissors.round', {
      round: index + 1,
      first: name(0),
      second: name(1),
      a: `${ICONS[round.choices[0]]} ${label(round.choices[0])}`,
      b: `${label(round.choices[1])} ${ICONS[round.choices[1]]}`,
    });
  };
  const other = seat === 0 ? 1 : seat === 1 ? 0 : null;
  return (
    <div ref={motion} data-game-surface="rock-paper-scissors" className="mx-auto w-full max-w-2xl space-y-4">
      <p className="text-center text-lg font-bold" data-testid="rps-score">
        {t('rock-paper-scissors.score', {
          first: name(0),
          second: name(1),
          a: view.score[0],
          b: view.score[1],
          target: view.target,
        })}
      </p>
      {last && (
        <div className="rounded-ui bg-surface-raised p-4 text-center" data-testid="rps-last-round">
          <p className="text-4xl" aria-hidden="true">
            {ICONS[last.choices[0]]} <span className="text-muted-foreground">vs</span>{' '}
            {ICONS[last.choices[1]]}
          </p>
          <p className="font-semibold">{roundText(view.rounds.length - 1)}</p>
          <p>
            {last.winner === null
              ? t('rock-paper-scissors.round.tie')
              : t('rock-paper-scissors.round.won', { player: name(last.winner) })}
          </p>
        </div>
      )}
      {!view.over && (
        <section aria-label={t('rock-paper-scissors.choose')} className="space-y-2">
          <h2 className="text-center font-bold">
            {view.yourChoice
              ? t('rock-paper-scissors.your-choice', { choice: label(view.yourChoice) })
              : t('rock-paper-scissors.choose')}
          </h2>
          <div className="grid grid-cols-3 gap-3">
            {CHOICES.map((choice) => {
              const enabled = canAct && pendingActionId === null && view.yourChoice === null;
              return (
                <button
                  key={choice}
                  type="button"
                  data-testid={`rps-${choice}`}
                  aria-disabled={!enabled}
                  aria-pressed={view.yourChoice === choice}
                  onClick={() => {
                    if (enabled) dispatch({ type: 'choose', choice });
                  }}
                  className={cx(
                    'flex min-h-28 flex-col items-center justify-center gap-1 rounded-ui border-2 border-border bg-surface text-lg font-bold transition',
                    enabled
                      ? 'cursor-pointer hover:-translate-y-1 hover:border-primary'
                      : 'cursor-default opacity-70',
                    view.yourChoice === choice ? 'border-primary ring-4 ring-primary/30' : '',
                  )}
                >
                  <span className="text-5xl" aria-hidden="true">
                    {ICONS[choice]}
                  </span>
                  {label(choice)}
                </button>
              );
            })}
          </div>
          {other !== null && view.chosen[other] && (
            <p className="text-center text-muted-foreground">
              {t('rock-paper-scissors.opponent-ready', { player: name(other) })}
            </p>
          )}
          {view.yourChoice && !(other !== null && view.chosen[other]) && (
            <p className="text-center text-muted-foreground">{t('rock-paper-scissors.waiting')}</p>
          )}
        </section>
      )}
      {view.rounds.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">{t('rock-paper-scissors.history')}</summary>
          <ol className="mt-2 space-y-1">
            {view.rounds.map((_, index) => (
              <li key={index}>{roundText(index)}</li>
            ))}
          </ol>
        </details>
      )}
      <LiveRegion message={last ? roundText(view.rounds.length - 1) : ''} />
    </div>
  );
}
