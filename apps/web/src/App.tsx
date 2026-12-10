import { directionOf, type Locale } from '@patriki/i18n';
import type { PlatformServices } from '@patriki/platform';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { hrefOf, useRoute } from './router';
import { AboutScreen } from './screens/AboutScreen';
import { AccountScreen } from './screens/AccountScreen';
import { GameScreen } from './screens/GameScreen';
import { HomeScreen } from './screens/HomeScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import type { SettingsHook } from './settings';
import { useT } from './translate';

/** Tracks a CSS media query, for example the system color scheme or reduced motion. */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** Applies language, direction and theme to <html>; returns the theme actually shown. */
function useDocumentSettings(useSettings: SettingsHook): 'light' | 'dark' {
  const { i18n } = useTranslation();
  const locale = useSettings((settings) => settings.locale);
  const theme = useSettings((settings) => settings.theme);
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const resolved = theme === 'dark' || (theme === 'system' && systemDark) ? 'dark' : 'light';
  useEffect(() => {
    void i18n.changeLanguage(locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = directionOf(locale);
  }, [i18n, locale]);
  useEffect(() => {
    document.documentElement.dataset['theme'] = resolved;
  }, [resolved]);
  return resolved;
}

function useOnline(platform: PlatformServices): boolean {
  const [online, setOnline] = useState(() => platform.network.isOnline());
  useEffect(() => platform.network.onChange(setOnline), [platform]);
  return online;
}

export function App({
  platform,
  useSettings,
}: {
  readonly platform: PlatformServices;
  readonly useSettings: SettingsHook;
}) {
  const theme = useDocumentSettings(useSettings);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const t = useT(useSettings);
  const route = useRoute();
  const online = useOnline(platform);
  const locale: Locale = useSettings((settings) => settings.locale);
  const update = useSettings((settings) => settings.update);

  let content: ReactNode;
  if (route.name === 'settings') content = <SettingsScreen t={t} useSettings={useSettings} />;
  else if (route.name === 'about')
    content = <AboutScreen t={t} platform={platform} locale={locale} online={online} />;
  else if (route.name === 'account')
    content =
      platform.device.shell === 'browser' || platform.accounts ? (
        <AccountScreen t={t} bridge={platform.accounts} />
      ) : (
        <p role="status">{t('account.unavailable')}</p>
      );
  else if (route.name === 'play') {
    content = (
      <GameScreen
        t={t}
        gameId={route.gameId}
        locale={locale}
        direction={directionOf(locale)}
        theme={theme}
        reducedMotion={reducedMotion}
      />
    );
  } else content = <HomeScreen t={t} accounts={platform.device.shell === 'browser' || !!platform.accounts} />;

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:rounded-ui focus:bg-surface focus:p-3"
      >
        {t('a11y.skipToContent')}
      </a>
      <header className="border-b border-border bg-surface">
        <nav className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3" aria-label={t('app.name')}>
          <a href={hrefOf({ name: 'home' })} className="me-auto text-2xl font-extrabold text-primary">
            {t('app.name')}
          </a>
          <a href={hrefOf({ name: 'home' })} className="rounded-ui px-3 py-2 hover:bg-surface-raised">
            {t('nav.home')}
          </a>
          <a href={hrefOf({ name: 'settings' })} className="rounded-ui px-3 py-2 hover:bg-surface-raised">
            {t('nav.settings')}
          </a>
          <button
            type="button"
            lang={locale === 'fa' ? 'en' : 'fa'}
            onClick={() => update({ locale: locale === 'fa' ? 'en' : 'fa' })}
            className="rounded-ui border border-input px-3 py-2 font-semibold hover:bg-surface-raised"
          >
            {locale === 'fa' ? t('language.en') : t('language.fa')}
          </button>
        </nav>
      </header>
      {!online && (
        <p role="status" className="bg-accent px-4 py-2 text-center text-accent-foreground">
          {t('status.offline')}
        </p>
      )}
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {content}
      </main>
      <footer className="border-t border-border px-4 py-4 text-center text-sm text-muted-foreground">
        <a href={hrefOf({ name: 'about' })} className="me-3 text-primary underline">
          {t('about.title')}
        </a>
        {t('footer.license')}
      </footer>
    </div>
  );
}
