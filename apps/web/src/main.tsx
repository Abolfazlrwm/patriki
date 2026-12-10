import { createI18n } from '@patriki/i18n';
import { createPlatform } from '@patriki/platform';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { App } from './App';
import { gameModules } from './games/registry.generated';
import { createSettingsStore, loadSettings } from './settings';
import './styles.css';

async function start(): Promise<void> {
  const platform = await createPlatform(__APP_VERSION__);
  const settings = await loadSettings(platform.storage, navigator.languages);
  const useSettings = createSettingsStore(settings, platform.storage);
  // Game names and descriptions appear on the home screen, so every game's strings load at start-up.
  const gameMessages = await Promise.all(gameModules.map((game) => game.loadMessages()));
  const i18n = await createI18n(settings.locale, gameMessages);
  const container = document.getElementById('root');
  if (!container) throw new Error('Missing #root element');
  createRoot(container).render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <App platform={platform} useSettings={useSettings} />
      </I18nextProvider>
    </StrictMode>,
  );
}

start().catch((error: unknown) => {
  console.error(error);
  const root = document.getElementById('root');
  if (root) root.textContent = 'patriki could not start.';
});
