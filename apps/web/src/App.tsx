import { directionOf, type Locale } from '@patriki/i18n';
import type { PlatformServices } from '@patriki/platform';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Spinner, PavilionMark } from '@patriki/ui';
import { useTranslation } from 'react-i18next';
import type { ModeAvailability } from './games/catalog';
import type { ProgressHook } from './progress';
import type { RecentHook } from './recent';
import { hrefOf, useRoute, type Route } from './router';
import { CatalogScreen } from './screens/CatalogScreen';
import { HomeScreen } from './screens/HomeScreen';
import type { SettingsHook } from './settings';
import { useT } from './translate';
import { audio } from './experience/audio';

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

// Screens that need the game runtime or the network stack load on demand, keeping start-up small.
const SettingsScreen = lazy(async () => ({
  default: (await import('./screens/SettingsScreen')).SettingsScreen,
}));
const AboutScreen = lazy(async () => ({ default: (await import('./screens/AboutScreen')).AboutScreen }));
const ServerPicker = lazy(async () => ({ default: (await import('./screens/ServerPicker')).ServerPicker }));
const AccountScreen = lazy(async () => ({
  default: (await import('./screens/AccountScreen')).AccountScreen,
}));
const LanScreen = lazy(async () => ({ default: (await import('./screens/LanScreen')).LanScreen }));
const OnlineScreen = lazy(async () => ({ default: (await import('./screens/OnlineScreen')).OnlineScreen }));
const GameScreen = lazy(async () => ({ default: (await import('./screens/GameScreen')).GameScreen }));

/**
 * Online play needs the game server's API and Socket.IO endpoint on the same origin, which the
 * browser build has (through the dev/preview proxy or a reverse proxy). Native shells
 * can open a trusted operator separately. Local network discovery needs a native bridge.
 */
export function modeAvailability(platform: PlatformServices): ModeAvailability {
  return {
    lan: !!platform.lan.native,
    online: platform.device.shell === 'browser' || !!platform.openOnlineServer,
  };
}

const navLink = (active: boolean) =>
  `rounded-ui px-3 py-2 hover:bg-surface-raised ${active ? 'bg-surface-raised font-semibold text-primary' : ''}`;

export function App({
  platform,
  useSettings,
  useRecent,
  useProgress,
}: {
  readonly platform: PlatformServices;
  readonly useSettings: SettingsHook;
  readonly useRecent: RecentHook;
  readonly useProgress: ProgressHook;
}) {
  const theme = useDocumentSettings(useSettings);
  const systemMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const decorativeMotion = useSettings((settings) => settings.decorativeMotion);
  const reducedMotion = systemMotion || !decorativeMotion;
  const finish = useSettings((state) => state.finish ?? 'classic');
  useEffect(() => {
    document.documentElement.dataset['finish'] = finish;
  }, [finish]);
  const audioPrefs = useSettings((settings) => settings.audio);
  useEffect(() => {
    document.documentElement.dataset['motion'] = reducedMotion ? 'off' : 'on';
  }, [reducedMotion]);
  useEffect(() => {
    audio.configure(audioPrefs);
  }, [audioPrefs]);
  useEffect(() => {
    const gesture = (event: Event) => {
      if (event.isTrusted) void audio.unlock();
    };
    const click = (event: MouseEvent) => {
      if (
        !event.isTrusted ||
        !(event.target instanceof Element) ||
        event.target.closest('[data-game-surface]')
      )
        return;
      if (event.target.closest('a[href]')) audio.play('open');
      else if (event.target.closest('button:not(:disabled)')) audio.play('tap');
    };
    const visibility = () => audio.background(document.visibilityState !== 'visible');
    const paused = platform.lifecycle.onPause(() => audio.background(true));
    const resumed = platform.lifecycle.onResume(visibility);
    window.addEventListener('pointerdown', gesture, { capture: true });
    window.addEventListener('keydown', gesture, { capture: true });
    document.addEventListener('click', click);
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return () => {
      paused();
      resumed();
      window.removeEventListener('pointerdown', gesture, true);
      window.removeEventListener('keydown', gesture, true);
      document.removeEventListener('click', click);
      document.removeEventListener('visibilitychange', visibility);
      audio.background(true);
    };
  }, [platform]);
  const t = useT(useSettings);
  const route = useRoute();
  const online = useOnline(platform);
  const locale: Locale = useSettings((settings) => settings.locale);
  const update = useSettings((settings) => settings.update);
  const addRecent = useRecent((store) => store.add);
  const recordResult = useProgress((store) => store.record);
  const availability = modeAvailability(platform);
  const accounts = platform.device.shell === 'browser' || !!platform.accounts;
  const section: Route['name'] = route.name === 'play' ? 'games' : route.name;

  let content: ReactNode;
  if (route.name === 'settings')
    content = <SettingsScreen t={t} useSettings={useSettings} useProgress={useProgress} />;
  else if (route.name === 'about')
    content = <AboutScreen t={t} platform={platform} locale={locale} online={online} />;
  else if (route.name === 'account')
    content =
      platform.device.shell === 'browser' || platform.accounts ? (
        <AccountScreen t={t} bridge={platform.accounts} />
      ) : (
        <p role="status">{t('account.unavailable')}</p>
      );
  else if (route.name === 'lan')
    content = platform.lan.native ? (
      <LanScreen
        initialGame={route.gameId ?? 'connect-four'}
        native={platform.lan.native}
        os={platform.device.os}
        version={platform.device.appVersion}
        locale={locale}
        theme={theme}
        reducedMotion={reducedMotion}
        t={t}
      />
    ) : (
      <p role="status">{t('lan.nativeOnly')}</p>
    );
  else if (route.name === 'games')
    content = <CatalogScreen t={t} availability={availability} useProgress={useProgress} />;
  else if (route.name === 'online')
    content = platform.openOnlineServer ? (
      <ServerPicker t={t} gameId={route.gameId} open={platform.openOnlineServer} />
    ) : availability.online ? (
      <OnlineScreen
        key={route.gameId ?? ''}
        t={t}
        gameId={route.gameId}
        locale={locale}
        direction={directionOf(locale)}
        theme={theme}
        reducedMotion={reducedMotion}
      />
    ) : (
      <p role="status">{t('home.online.unavailable')}</p>
    );
  else if (route.name === 'play') {
    content = (
      <GameScreen
        key={route.gameId}
        t={t}
        gameId={route.gameId}
        locale={locale}
        direction={directionOf(locale)}
        theme={theme}
        reducedMotion={reducedMotion}
        availability={availability}
        onStart={addRecent}
        onResult={recordResult}
        useProgress={useProgress}
      />
    );
  } else
    content = (
      <HomeScreen
        t={t}
        accounts={accounts}
        operatorRequired={!!platform.openOnlineServer}
        online={online}
        availability={availability}
        useRecent={useRecent}
        useProgress={useProgress}
      />
    );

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
      <header className="pavilion-nav border-b border-border bg-surface">
        <nav
          className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-3"
          aria-label={t('nav.main')}
        >
          <a
            href={hrefOf({ name: 'home' })}
            className="pavilion-brand me-auto text-2xl font-extrabold text-primary"
          >
            <PavilionMark />
            {t('app.name')}
          </a>
          <a
            href={hrefOf({ name: 'home' })}
            className={navLink(section === 'home')}
            aria-current={section === 'home' ? 'page' : undefined}
          >
            {t('nav.home')}
          </a>
          <a
            href={hrefOf({ name: 'games' })}
            className={navLink(section === 'games')}
            aria-current={section === 'games' ? 'page' : undefined}
            data-testid="nav-games"
          >
            {t('nav.games')}
          </a>
          {platform.lan.native && (
            <a
              href={hrefOf({ name: 'lan' })}
              className={navLink(section === 'lan')}
              aria-current={section === 'lan' ? 'page' : undefined}
              data-testid="nav-lan"
            >
              {t('lan.title')}
            </a>
          )}
          {availability.online && (
            <a
              href={hrefOf({ name: 'online', gameId: null })}
              className={navLink(section === 'online')}
              aria-current={section === 'online' ? 'page' : undefined}
              data-testid="nav-online"
            >
              {t('nav.online')}
            </a>
          )}
          {accounts && (
            <a
              href={hrefOf({ name: 'account' })}
              className={navLink(section === 'account')}
              aria-current={section === 'account' ? 'page' : undefined}
            >
              {t('nav.account')}
            </a>
          )}
          <a
            href={hrefOf({ name: 'settings' })}
            className={navLink(section === 'settings')}
            aria-current={section === 'settings' ? 'page' : undefined}
          >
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
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Suspense fallback={<Spinner label={t('status.loading')} />}>
          <div key={route.name} className="screen-enter" data-screen={route.name}>
            {content}
          </div>
        </Suspense>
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
