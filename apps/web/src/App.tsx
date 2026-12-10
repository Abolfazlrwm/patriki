import { directionOf, toAsciiDigits, type Locale } from '@patriki/i18n';
import type { PlatformServices } from '@patriki/platform';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { hrefOf, useRoute } from './router';
import { GameScreen } from './screens/GameScreen';
import { HomeScreen } from './screens/HomeScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import type { SettingsHook } from './settings';

export type Translate = (key: string, params?: Readonly<Record<string, string | number>>) => string;

/** Translation with the user's digit preference applied (Persian or Latin digits in Persian). */
export function useT(useSettings: SettingsHook): Translate {
  const { t } = useTranslation();
  const digits = useSettings((settings) => settings.digits);
  const locale = useSettings((settings) => settings.locale);
  return useCallback<Translate>(
    (key, params) => {
      const text = t(key, params ?? {});
      return locale === 'fa' && digits === 'latin' && !key.startsWith('settings.digits')
        ? toAsciiDigits(text)
        : text;
    },
    [t, digits, locale],
  );
}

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
  } else content = <HomeScreen t={t} />;

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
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
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {content}
      </main>
      <footer className="border-t border-border px-4 py-4 text-center text-sm text-muted-foreground">
        {t('footer.license')}
      </footer>
    </div>
  );
}
