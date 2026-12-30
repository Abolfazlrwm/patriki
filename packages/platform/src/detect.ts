/// <reference lib="dom" />
import { createBrowserPlatform } from './browser.js';
import type { PlatformServices } from './types.js';

/**
 * Picks the adapter for the running shell. Native adapters are loaded lazily, so the browser
 * build never downloads Tauri or Capacitor code it cannot use.
 */
export async function createPlatform(
  appVersion: string,
  developmentOrigin?: 'http://127.0.0.1:5317',
): Promise<PlatformServices> {
  // A remote online WebView runs the *browser* client, not a native adapter. Its label has no IPC grants.
  const origin = window.location?.origin;
  const bundled =
    ['https://tauri.localhost', 'http://tauri.localhost'].includes(origin) ||
    (developmentOrigin !== undefined && origin === developmentOrigin) ||
    (window.location?.protocol === 'tauri:' && window.location.hostname === 'localhost');
  if ('__TAURI_INTERNALS__' in window && bundled) {
    const { createTauriPlatform } = await import('./tauri.js');
    return createTauriPlatform();
  }
  const capacitor = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (capacitor?.isNativePlatform?.()) {
    const { createCapacitorPlatform } = await import('./capacitor.js');
    return createCapacitorPlatform();
  }
  return createBrowserPlatform(appVersion);
}
