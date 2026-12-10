import { cx } from '@patriki/ui';
import { useId, useMemo, useState } from 'react';
import { CATALOG_TAGS, filterGames, type CatalogTag, type ModeAvailability } from '../games/catalog';
import { gameModules } from '../games/registry.generated';
import type { Translate } from '../translate';
import { GameCard } from './GameCard';

type Filter = CatalogTag | 'all';

/** All games, with search (by localized name and description) and category filters. */
export function CatalogScreen({
  t,
  availability,
}: {
  readonly t: Translate;
  readonly availability: ModeAvailability;
}) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<Filter>('all');
  const searchId = useId();
  const games = useMemo(() => filterGames(gameModules, query, tag, t), [query, tag, t]);
  const filters: readonly Filter[] = ['all', ...CATALOG_TAGS];
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-extrabold">{t('catalog.title')}</h1>
        <p className="text-muted-foreground">{t('catalog.subtitle', { count: gameModules.length })}</p>
      </div>
      <div className="space-y-3">
        <label htmlFor={searchId} className="block font-semibold">
          {t('catalog.search')}
        </label>
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('catalog.searchPlaceholder')}
          data-testid="catalog-search"
          className="w-full rounded-ui border border-input bg-surface px-4 py-3 text-foreground"
        />
        <div role="group" aria-label={t('catalog.categories')} className="flex flex-wrap gap-2">
          {filters.map((filter) => (
            <button
              key={filter}
              type="button"
              aria-pressed={tag === filter}
              data-testid={`category-${filter}`}
              onClick={() => setTag(filter)}
              className={cx(
                'min-h-11 rounded-full border px-4 font-semibold transition',
                tag === filter
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input bg-surface hover:bg-surface-raised',
              )}
            >
              {t(`catalog.category.${filter}`)}
            </button>
          ))}
        </div>
      </div>
      <p role="status" className="text-sm text-muted-foreground" data-testid="catalog-count">
        {t('catalog.results', { count: games.length })}
      </p>
      {games.length === 0 ? (
        <div className="rounded-ui border border-dashed border-border p-8 text-center">
          <p className="font-semibold">{t('catalog.empty')}</p>
          <button
            type="button"
            className="mt-3 min-h-11 rounded-ui px-4 text-primary underline"
            onClick={() => {
              setQuery('');
              setTag('all');
            }}
          >
            {t('catalog.clear')}
          </button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((module) => (
            <li key={module.metadata.id}>
              <GameCard module={module} t={t} availability={availability} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
