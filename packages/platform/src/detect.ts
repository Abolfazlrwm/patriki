/// <reference lib="dom" />
import { createBrowserPlatform } from './browser.js';
import type { PlatformServices } from './types.js';

/**
 * Picks the adapter for the running shell. Native adapters are loaded lazily, so the browser
 * build never downloads Tauri or Capacitor code it cannot use.
 */
export async function createPlatform(appVersion: string): Promise<PlatformServices> {
  if ('__TAURI_INTERNALS__' in window) {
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
