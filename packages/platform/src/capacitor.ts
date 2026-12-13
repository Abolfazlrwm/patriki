/// <reference lib="dom" />
import { Browser } from '@capacitor/browser';
import { onlineServerUrl } from './server-origin.js';
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { createNativeLan, type LanCommand } from './lan.js';

const lanPlugin = registerPlugin<{ request(options: { command: LanCommand }): Promise<{ value: unknown }> }>(
  'PatrikiLan',
);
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
 * are not implemented. Android LAN uses a narrowly scoped native plugin; it never stores credentials.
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
    lan:
      Capacitor.getPlatform() === 'android'
        ? {
            native: createNativeLan(async (command) => (await lanPlugin.request({ command })).value),
            host: { available: true },
            join: { available: true },
            discovery: { available: true },
          }
        : {
            host: { available: false },
            join: { available: false },
            discovery: { available: false },
          },
  };
}
