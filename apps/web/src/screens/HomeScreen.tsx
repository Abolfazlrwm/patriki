import { Card, PavilionScene, Medallion } from '@patriki/ui';
import { FEATURED, type ModeAvailability } from '../games/catalog';
import { gameModules } from '../games/registry.generated';
import type { ProgressHook } from '../progress';
import type { RecentHook } from '../recent';
import { hrefOf } from '../router';
import type { Translate } from '../translate';
import { GameCard } from './GameCard';

const link =
  'inline-flex min-h-11 items-center justify-center rounded-ui px-4 font-semibold transition hover:brightness-110';

export function HomeScreen({
  t,
  accounts,
  online,
  availability,
  operatorRequired = false,
  useRecent,
  useProgress,
}: {
  readonly t: Translate;
  readonly accounts: boolean;
  /** Whether this device currently has a network connection. */
  readonly online: boolean;
  readonly availability: ModeAvailability;
  readonly operatorRequired?: boolean;
  readonly useRecent: RecentHook;
  readonly useProgress: ProgressHook;
}) {
  const recentIds = useRecent((store) => store.ids);
  const favoriteIds = useProgress((store) => store.favorites);
  const history = useProgress((store) => store.history);
  const toggleFavorite = useProgress((store) => store.toggleFavorite);
  const byId = new Map(gameModules.map((module) => [module.metadata.id, module]));
  const featured = FEATURED.flatMap((id) => byId.get(id) ?? []);
  const recent = recentIds.flatMap((id) => byId.get(id) ?? []);
  const favorites = favoriteIds.flatMap((id) => byId.get(id) ?? []);
  const results = history.slice(0, 5).flatMap((entry) => {
    const module = byId.get(entry.gameId);
    return module ? [{ entry, module }] : [];
  });
  const onlineGames = gameModules.filter((module) => module.metadata.modes.online).length;
  return (
    <div className="space-y-8">
      <section className="pavilion-hero" aria-labelledby="home-title">
        <div className="hero-copy">
          <div className="eyebrow hero-caption">{t('pavilion.series')}</div>
          <h1 id="home-title" className="pavilion-heading mt-3 text-[length:var(--display)] font-extrabold">
            {t('pavilion.title')}
          </h1>
          <p className="mt-2 max-w-2xl text-lg">{t('home.hero', { count: gameModules.length })}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a
              href={hrefOf({ name: 'games' })}
              className={`${link} pavilion-link hero-primary`}
              data-testid="home-browse"
            >
              {t('home.browse')}
            </a>
            <a
              href={hrefOf({ name: 'play', gameId: 'connect-four' })}
              className={`${link} pavilion-link hero-alt`}
              data-testid="home-quick-play"
            >
              {t('home.quickPlay')}
            </a>
          </div>
        </div>
        <PavilionScene />
      </section>

      <section className="pavilion-tools" aria-label={t('home.status')}>
        <Card className="space-y-2" data-testid="home-connection">
          <div className="flex items-center gap-3">
            <Medallion kind="leaf" />
            <div>
              <div className="eyebrow text-muted-foreground">{t('pavilion.local')}</div>
              <h2 className="text-lg font-bold">{t('home.connection.title')}</h2>
            </div>
          </div>
          <p className="text-muted-foreground">
            {online ? t('home.connection.online') : t('home.connection.offline')}
          </p>
          <p className="text-sm text-muted-foreground">{t('home.offlineGames')}</p>
        </Card>
        {availability.lan && (
          <Card className="space-y-2" data-testid="home-nearby">
            <div className="flex items-center gap-3">
              <Medallion kind="star" />
              <div>
                <div className="eyebrow text-muted-foreground">{t('pavilion.native')}</div>
                <h2 className="text-lg font-bold">{t('lan.title')}</h2>
              </div>
            </div>
            <p className="text-muted-foreground">{t('pavilion.localPlay')}</p>
            <a className={`${link} bg-primary text-primary-foreground`} href={hrefOf({ name: 'lan' })}>
              {t('pavilion.roomEntry')}
            </a>
          </Card>
        )}
        {availability.online ? (
          <Card className="space-y-2" data-testid="home-online">
            <div className="flex items-center gap-3">
              <Medallion kind="moon" />
              <div>
                <div className="eyebrow text-muted-foreground">{t('pavilion.network')}</div>
                <h2 className="text-lg font-bold">{t('online.title')}</h2>
              </div>
            </div>
            <p className="text-muted-foreground">
              {operatorRequired ? t('home.online.operator') : t('home.online.ready', { count: onlineGames })}
            </p>
            <a
              href={hrefOf({ name: 'online', gameId: null })}
              className={`${link} bg-primary text-primary-foreground`}
            >
              {t('home.online.open')}
            </a>
          </Card>
        ) : (
          <Card className="space-y-2" data-testid="home-online">
            <div className="flex items-center gap-3">
              <Medallion kind="moon" />
              <div>
                <div className="eyebrow text-muted-foreground">{t('pavilion.network')}</div>
                <h2 className="text-lg font-bold">{t('online.title')}</h2>
              </div>
            </div>
            <p className="text-muted-foreground">{t('home.online.unavailable')}</p>
          </Card>
        )}
      </section>

      {favorites.length > 0 && (
        <section className="space-y-3" aria-labelledby="home-favorites">
          <h2 id="home-favorites" className="text-2xl font-bold">
            {t('home.favorites')}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="home-favorites-list">
            {favorites.slice(0, 6).map((module) => (
              <li key={module.metadata.id}>
                <GameCard
                  module={module}
                  t={t}
                  availability={availability}
                  compact
                  favorite
                  onToggleFavorite={toggleFavorite}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {results.length > 0 && (
        <section className="space-y-3" aria-labelledby="home-results">
          <h2 id="home-results" className="text-2xl font-bold">
            {t('home.results')}
          </h2>
          <Card>
            <ul className="divide-y divide-border" data-testid="home-results-list">
              {results.map(({ entry, module }) => (
                <li
                  key={`${entry.at}-${entry.gameId}`}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
                >
                  <a
                    href={hrefOf({ name: 'play', gameId: module.metadata.id })}
                    className="me-auto font-semibold text-primary underline"
                  >
                    {t(module.metadata.nameKey)}
                  </a>
                  <span className="text-sm text-muted-foreground">{t(`progress.mode.${entry.mode}`)}</span>
                  <span className="font-semibold">{t(`progress.outcome.${entry.outcome}`)}</span>
                  {entry.score !== null && (
                    <span className="text-sm">{t('game.result.score', { score: entry.score })}</span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {recent.length > 0 && (
        <section className="space-y-3" aria-labelledby="home-recent">
          <h2 id="home-recent" className="text-2xl font-bold">
            {t('home.recent')}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="home-recent-list">
            {recent.slice(0, 3).map((module) => (
              <li key={module.metadata.id}>
                <GameCard module={module} t={t} availability={availability} compact />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3" aria-labelledby="home-featured">
        <div className="eyebrow text-muted-foreground">{t('pavilion.feature')}</div>
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 id="home-featured" className="me-auto text-2xl font-bold">
            {t('home.featured')}
          </h2>
          <a href={hrefOf({ name: 'games' })} className="text-primary underline">
            {t('home.allGames', { count: gameModules.length })}
          </a>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featured.map((module) => (
            <li key={module.metadata.id}>
              <GameCard module={module} t={t} availability={availability} compact />
            </li>
          ))}
        </ul>
      </section>

      {accounts && (
        <p className="text-sm text-muted-foreground">
          {t('home.accountNote')}{' '}
          <a className="text-primary underline" href={hrefOf({ name: 'account' })}>
            {t('account.title')}
          </a>
        </p>
      )}
      <p className="text-sm text-muted-foreground">{t('home.localNotice')}</p>
    </div>
  );
}
