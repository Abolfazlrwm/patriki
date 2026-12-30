import { createI18n } from '@patriki/i18n';
import { createPlatform } from '@patriki/platform';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { App } from './App';
import { gameModules } from './games/registry.generated';
import { createProgressStore, loadProgress } from './progress';
import { createRecentStore, loadRecent } from './recent';
import { createSettingsStore, loadSettings } from './settings';
import './styles.css';

async function start(): Promise<void> {
  // Keep the exact Tauri development origin out of production bundles, including the APK.
  const platform = await createPlatform(
    __APP_VERSION__,
    import.meta.env.DEV ? 'http://127.0.0.1:5317' : undefined,
  );
  const settings = await loadSettings(platform.storage, navigator.languages);
  const useSettings = createSettingsStore(settings, platform.storage);
  const known = new Set(gameModules.map((game) => game.metadata.id));
  const useRecent = createRecentStore(await loadRecent(platform.storage, known), platform.storage);
  const useProgress = createProgressStore(await loadProgress(platform.storage, known), platform.storage);
  // Game names and descriptions appear in the catalog, so every game's strings (small JSON chunks)
  // load at start-up. Engines, renderers and AI stay code-split until a game is opened.
  const gameMessages = await Promise.all(gameModules.map((game) => game.loadMessages()));
  const i18n = await createI18n(settings.locale, gameMessages);
  const container = document.getElementById('root');
  if (!container) throw new Error('Missing #root element');
  createRoot(container).render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <App platform={platform} useSettings={useSettings} useRecent={useRecent} useProgress={useProgress} />
      </I18nextProvider>
    </StrictMode>,
  );
}

start().catch((error: unknown) => {
  console.error(error);
  const root = document.getElementById('root');
  if (root) root.textContent = 'patriki could not start.';
});
