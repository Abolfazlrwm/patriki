/// <reference lib="dom" />
import type { LanSocket } from '@patriki/net';
import {
  unavailableSecureStorage,
  type DeviceInfo,
  type Haptics,
  type KeyValueStore,
  type LanServices,
  type Lifecycle,
  type NetworkStatus,
  type Notifications,
  type OperatingSystem,
  type PlatformServices,
} from './types.js';

export function detectOs(userAgent: string): OperatingSystem {
  if (/Android/i.test(userAgent)) return 'android';
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  if (/Windows/i.test(userAgent)) return 'windows';
  if (/Mac OS X|Macintosh/i.test(userAgent)) return 'macos';
  if (/Linux/i.test(userAgent)) return 'linux';
  return 'unknown';
}

/** Settings store on top of `localStorage` (prefixed keys). */
export function localStorageStore(prefix = 'patriki:'): KeyValueStore {
  return {
    get: (key) => Promise.resolve(window.localStorage.getItem(prefix + key)),
    set: (key, value) => {
      window.localStorage.setItem(prefix + key, value);
      return Promise.resolve();
    },
    remove: (key) => {
      window.localStorage.removeItem(prefix + key);
      return Promise.resolve();
    },
  };
}

export const documentLifecycle: Lifecycle = {
  onResume: (handler) => {
    const listener = () => {
      if (document.visibilityState === 'visible') handler();
    };
    document.addEventListener('visibilitychange', listener);
    return () => document.removeEventListener('visibilitychange', listener);
  },
  onPause: (handler) => {
    const listener = () => {
      if (document.visibilityState === 'hidden') handler();
    };
    document.addEventListener('visibilitychange', listener);
    return () => document.removeEventListener('visibilitychange', listener);
  },
};

export const browserNetwork: NetworkStatus = {
  isOnline: () => navigator.onLine,
  onChange: (handler) => {
    const online = () => handler(true);
    const offline = () => handler(false);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    };
  },
};

function browserHaptics(): Haptics {
  const available = typeof navigator.vibrate === 'function';
  return available
    ? {
        available,
        impact: (style) => void navigator.vibrate(style === 'heavy' ? 30 : style === 'medium' ? 20 : 10),
      }
    : { available, reason: 'The Vibration API is not supported here', impact: () => undefined };
}

function browserNotifications(): Notifications {
  if (typeof Notification === 'undefined') {
    return {
      available: false,
      reason: 'The Notifications API is not supported here',
      notify: () => Promise.resolve(),
    };
  }
  return {
    available: true,
    notify: async (title, body) => {
      const permission =
        Notification.permission === 'default'
          ? await Notification.requestPermission()
          : Notification.permission;
      if (permission === 'granted') new Notification(title, { body });
    },
  };
}

/** Wraps a standard WebSocket as a LAN text socket. */
export function webSocketLanSocket(url: string): Promise<LanSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.addEventListener('open', () => {
      resolve({
        send: (text) => socket.send(text),
        close: () => socket.close(),
        onMessage: (handler) =>
          socket.addEventListener('message', (event) => {
            if (typeof event.data === 'string') handler(event.data);
          }),
        onClose: (handler) =>
          socket.addEventListener('close', (event) => handler(event.reason || String(event.code))),
      });
    });
    socket.addEventListener('error', () => reject(new Error(`Could not connect to ${url}`)));
  });
}

/** Browsers can join a LAN host over ws:// only from an http: page; https: pages block it (mixed content). */
export function browserLan(protocol: string): LanServices {
  const canJoin = protocol === 'http:';
  return {
    host: { available: false, reason: 'Browsers cannot accept incoming connections' },
    join: canJoin
      ? { available: true, connect: webSocketLanSocket }
      : { available: false, reason: 'ws:// is blocked as mixed content on secure pages' },
    discovery: { available: false, reason: 'Browsers cannot browse mDNS services' },
  };
}

export function createBrowserPlatform(appVersion: string): PlatformServices {
  const device: DeviceInfo = { shell: 'browser', os: detectOs(navigator.userAgent), appVersion };
  return {
    device,
    storage: localStorageStore(),
    secureStorage: unavailableSecureStorage('Browsers have no OS-backed secure storage'),
    lifecycle: documentLifecycle,
    network: browserNetwork,
    haptics: browserHaptics(),
    notifications: browserNotifications(),
    lan: browserLan(window.location.protocol),
  };
}
