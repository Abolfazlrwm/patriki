/// <reference lib="dom" />
import { Browser } from '@capacitor/browser';
import { onlineServerUrl } from './server-origin.js';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { browserNetwork, localStorageStore } from './browser.js';
import { unavailableSecureStorage, type Lifecycle, type PlatformServices } from './types.js';

export const isCapacitor = (): boolean => Capacitor.isNativePlatform();

/** Android lifecycle through @capacitor/app (resume and pause events). */
const capacitorLifecycle: Lifecycle = {
  onResume: (handler) => {
    const listener = App.addListener('resume', handler);
    return () => void listener.then((registration) => registration.remove());
  },
  onPause: (handler) => {
    const listener = App.addListener('pause', handler);
    return () => void listener.then((registration) => registration.remove());
  },
};

/**
 * Android adapter (Capacitor 9). Phase 1 status: lifecycle and network status are wired. Settings
 * use WebView storage, which Android may clear (S-16); durable storage (SP-05), the Keystore (SP-04)
 * and the native LAN plugin (SP-02) are not implemented yet and report that they are unavailable.
 */
export async function createCapacitorPlatform(): Promise<PlatformServices> {
  const info = await App.getInfo();
  return {
    ...(Capacitor.getPlatform() === 'android'
      ? {
          openOnlineServer: (origin: string, game: string | null) =>
            Browser.open({ url: onlineServerUrl(origin, game) }),
        }
      : {}),
    device: {
      shell: 'capacitor',
      os: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
      appVersion: info.version,
    },
    storage: localStorageStore(),
    secureStorage: unavailableSecureStorage('The Android Keystore plugin (SP-04) is not installed yet'),
    lifecycle: capacitorLifecycle,
    network: browserNetwork,
    haptics: { available: false, reason: 'The haptics plugin is not installed yet', impact: () => undefined },
    notifications: {
      available: false,
      reason: 'Push and local notifications are not set up yet (Q-08)',
      notify: () => Promise.resolve(),
    },
    lan: {
      host: { available: false, reason: 'The Kotlin LAN host plugin (SP-02) is not implemented yet' },
      join: {
        available: false,
        reason:
          'ws:// is blocked from https://localhost (mixed content); the native bridge (SP-03) is pending',
      },
      discovery: { available: false, reason: 'NSD discovery (SP-02) is not implemented yet' },
    },
  };
}
