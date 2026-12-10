import type { GameModule } from '@patriki/game-sdk/react';
import { Badge, Card } from '@patriki/ui';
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
  /** Whether the game is a favourite; the star button shows when `onToggleFavorite` is given. */
  readonly favorite?: boolean;
  readonly onToggleFavorite?: (gameId: string) => void;
}) {
  const { metadata } = module;
  const headingId = `game-${metadata.id}-name`;
  return (
    <Card
      className="flex h-full flex-col gap-3"
      aria-labelledby={headingId}
      data-testid={`game-card-${metadata.id}`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-ui bg-primary text-xl font-extrabold text-primary-foreground"
        >
          {t(metadata.nameKey).slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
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
            <Badge>{t(key)}</Badge>
          </li>
        ))}
      </ul>
      <a
        href={hrefOf({ name: 'play', gameId: metadata.id })}
        data-testid={`play-${metadata.id}`}
        aria-describedby={headingId}
        className="mt-auto inline-flex min-h-11 items-center justify-center rounded-ui bg-primary px-4 font-semibold text-primary-foreground hover:brightness-110"
      >
        {t('home.play')}
      </a>
    </Card>
  );
}
