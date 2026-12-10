import { Badge, Card } from '@patriki/ui';
import type { Translate } from '../translate';
import { gameModules } from '../games/registry.generated';
import { hrefOf } from '../router';

export function HomeScreen({ t, accounts }: { readonly t: Translate; readonly accounts: boolean }) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-extrabold">{t('home.title')}</h1>
        <p className="text-muted-foreground">{t('app.tagline')}</p>
      </div>
      {accounts && (
        <a
          className="inline-flex min-h-11 items-center text-primary underline"
          href={hrefOf({ name: 'account' })}
        >
          {t('account.title')}
        </a>
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        {gameModules.map((game) => (
          <li key={game.metadata.id}>
            <Card className="flex h-full flex-col gap-3">
              <h2 className="text-xl font-bold">{t(game.metadata.nameKey)}</h2>
              <p className="text-muted-foreground">{t(game.metadata.descriptionKey)}</p>
              <div className="flex flex-wrap gap-2">
                {game.metadata.modes.offlineAI && <Badge>{t('game.mode.ai')}</Badge>}
                {game.metadata.modes.localMultiplayer && <Badge>{t('game.mode.local')}</Badge>}
              </div>
              <a
                href={hrefOf({ name: 'play', gameId: game.metadata.id })}
                className="mt-auto inline-flex min-h-11 items-center justify-center rounded-ui bg-primary px-4 font-semibold text-primary-foreground hover:brightness-110"
              >
                {t('home.play')}
              </a>
            </Card>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">{t('home.localNotice')}</p>
    </div>
  );
}
