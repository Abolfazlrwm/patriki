/// <reference lib="dom" />
import { invoke } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { browserNetwork, detectOs, documentLifecycle, localStorageStore } from './browser.js';
import { unavailableSecureStorage, type PlatformServices } from './types.js';

/** True inside the Tauri 2 desktop shell. */
export const isTauri = (): boolean => '__TAURI_INTERNALS__' in window;

/**
 * Desktop adapter (Tauri 2). Phase 1 status: settings, lifecycle and network status work through
 * the WebView; secure storage (SP-04) and the LAN host (SP-01) are not wired yet and say so.
 */
export async function createTauriPlatform(): Promise<PlatformServices> {
  const appVersion = await getVersion();
  return {
    ...((await invoke<boolean>('account_ready').catch(() => false))
      ? {
          accounts: {
            async request(operation, body, access) {
              const result = await invoke<{ status: number; token?: string; error?: string }>(
                'account_request',
                { operation, body: body ?? null, access: access ?? null },
              );
              return new Response(result.status === 204 ? null : JSON.stringify(result), {
                status: result.status,
                headers: { 'content-type': 'application/json' },
              });
            },
          },
        }
      : {}),
    openOnlineServer: (origin, game) => invoke<void>('open_online', { origin, game }),
    device: { shell: 'tauri', os: detectOs(navigator.userAgent), appVersion },
    storage: localStorageStore(),
    secureStorage: unavailableSecureStorage('Raw secret access is not granted to the WebView'),
    lifecycle: documentLifecycle,
    network: browserNetwork,
    haptics: { available: false, reason: 'Desktop devices have no haptics', impact: () => undefined },
    notifications: {
      available: false,
      reason: 'The notification plugin is not installed yet',
      notify: () => Promise.resolve(),
    },
    lan: {
      host: { available: false, reason: 'The Rust LAN host (SP-01) is not wired to the app yet' },
      join: { available: false, reason: 'The native LAN client bridge (SP-03) is not implemented yet' },
      discovery: { available: false, reason: 'mDNS browsing (SP-01) is not implemented yet' },
    },
  };
}
