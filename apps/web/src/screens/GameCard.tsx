import type { GameModule } from '@patriki/game-sdk/react';
import { Card, GameArt, shelfFor } from '@patriki/ui';
import { useId } from 'react';
import { minutesLabel, modeKeys, playerCountLabel, type ModeAvailability } from '../games/catalog';
import { hrefOf } from '../router';
import type { Translate } from '../translate';

/** One game in a list: name, short description, facts and the modes this build can really offer. */
export function GameCard({
  module,
  t,
  availability,
  compact = false,
  favorite,
  onToggleFavorite,
}: {
  readonly module: GameModule;
  readonly t: Translate;
  readonly availability: ModeAvailability;
  readonly compact?: boolean;
  /** Whether the game is a favorite; the star button shows when `onToggleFavorite` is given. */
  readonly favorite?: boolean;
  readonly onToggleFavorite?: (gameId: string) => void;
}) {
  const { metadata } = module;
  const headingId = useId();
  const shelf = shelfFor(metadata.id);
  return (
    <Card
      className="game-card flex h-full flex-col gap-3"
      data-shelf={shelf}
      aria-labelledby={headingId}
      data-testid={`game-card-${metadata.id}`}
    >
      {!compact && <GameArt id={metadata.id} large />}
      <div className="flex items-start gap-3">
        {compact && <GameArt id={metadata.id} />}
        <div className="min-w-0 flex-1">
          <div className="eyebrow text-muted-foreground">{t(`pavilion.shelf.${shelf}`)}</div>
          <h3 id={headingId} className="text-lg font-bold leading-tight">
            {t(metadata.nameKey)}
          </h3>
          <p className="text-sm text-muted-foreground">
            {playerCountLabel(metadata, t)} · {minutesLabel(metadata, t)}
          </p>
        </div>
        {onToggleFavorite && (
          <button
            type="button"
            aria-pressed={favorite === true}
            aria-label={t(favorite ? 'favorites.remove' : 'favorites.add', { game: t(metadata.nameKey) })}
            title={t(favorite ? 'favorites.remove' : 'favorites.add', { game: t(metadata.nameKey) })}
            onClick={() => onToggleFavorite(metadata.id)}
            data-testid={`favorite-${metadata.id}`}
            className={`flex size-11 shrink-0 items-center justify-center rounded-full text-2xl hover:bg-surface-raised ${favorite ? 'text-amber-500' : 'text-muted-foreground'}`}
          >
            <span aria-hidden="true">{favorite ? '★' : '☆'}</span>
          </button>
        )}
      </div>
      {!compact && <p className="text-muted-foreground">{t(metadata.descriptionKey)}</p>}
      <ul className="flex flex-wrap gap-2" aria-label={t('catalog.modes')}>
        {modeKeys(metadata, availability).map((key) => (
          <li key={key}>
            <span className="mode-chip" data-mode={key === 'lan.title' ? 'lan' : key.split('.').at(-1)}>
              {t(key)}
            </span>
          </li>
        ))}
      </ul>
      <a
        href={hrefOf({ name: 'play', gameId: metadata.id })}
        data-testid={`play-${metadata.id}`}
        aria-describedby={headingId}
        className="pavilion-link mt-auto inline-flex min-h-11 items-center justify-center rounded-ui bg-primary px-4 font-semibold text-primary-foreground hover:brightness-110"
      >
        {t('home.play')}
      </a>
    </Card>
  );
}
