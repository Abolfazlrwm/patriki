/**
 * Platform services (ARCHITECTURE.md §6). Application code talks to these interfaces only; the
 * browser, Tauri and Capacitor adapters implement them. A capability that a shell does not offer
 * reports `available: false` with a reason instead of pretending to work.
 */
import type { LanServerDriver, LanSocket, Unsubscribe } from '@patriki/net';
import type { NativeLan } from './lan.js';

export type Shell = 'browser' | 'tauri' | 'capacitor';
export type OperatingSystem = 'windows' | 'macos' | 'linux' | 'android' | 'ios' | 'unknown';

export interface DeviceInfo {
  readonly shell: Shell;
  readonly os: OperatingSystem;
  readonly appVersion: string;
}

/** Non-secret key/value data such as settings. */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface Capability {
  readonly available: boolean;
  /** Why the capability is unavailable (for logs and support), when it is. */
  readonly reason?: string;
}

/** Tokens and other secrets: OS keychain or Android Keystore only (D-24, SP-04). */
export interface SecureStorage extends Capability {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface Lifecycle {
  onResume(handler: () => void): Unsubscribe;
  onPause(handler: () => void): Unsubscribe;
}

export interface NetworkStatus {
  isOnline(): boolean;
  onChange(handler: (online: boolean) => void): Unsubscribe;
}

export interface Haptics extends Capability {
  impact(style: 'light' | 'medium' | 'heavy'): void;
}

export interface Notifications extends Capability {
  notify(title: string, body: string): Promise<void>;
}

export interface LanServices {
  readonly native?: NativeLan;
  readonly host: Capability & { readonly driver?: LanServerDriver };
  readonly join: Capability & { connect?(url: string): Promise<LanSocket> };
  readonly discovery: Capability;
}

export type AccountOperation =
  'login' | 'register' | 'forgot' | 'reset' | 'resume' | 'logout' | 'revokeAll' | 'verify' | 'resend';
/** Narrow native account operations: no arbitrary URL/headers, secret read or generic vault access. */
export interface AccountBridge {
  request(
    operation: AccountOperation,
    body?: Record<string, string>,
    access?: string | null,
  ): Promise<Response>;
}
export interface PlatformServices {
  readonly openOnlineServer?: (origin: string, game: string | null) => Promise<void>;
  readonly accounts?: AccountBridge;
  readonly device: DeviceInfo;
  readonly storage: KeyValueStore;
  readonly secureStorage: SecureStorage;
  readonly lifecycle: Lifecycle;
  readonly network: NetworkStatus;
  readonly haptics: Haptics;
  readonly notifications: Notifications;
  readonly lan: LanServices;
}

export class CapabilityUnavailableError extends Error {
  constructor(capability: string, reason: string) {
    super(`${capability} is not available: ${reason}`);
    this.name = 'CapabilityUnavailableError';
  }
}

export function unavailableSecureStorage(reason: string): SecureStorage {
  const fail = (): Promise<never> => Promise.reject(new CapabilityUnavailableError('Secure storage', reason));
  return { available: false, reason, get: fail, set: fail, remove: fail };
}
