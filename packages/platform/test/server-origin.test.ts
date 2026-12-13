import { describe, expect, it } from 'vitest';
import { onlineServerUrl } from '../src/server-origin.js';

describe('Android online server handoff', () => {
  it('opens only the requested origin and a game route, without passing local identity', () => {
    expect(onlineServerUrl('https://games.example:8443', 'go')).toBe(
      'https://games.example:8443/#/online/go',
    );
    expect(onlineServerUrl('https://games.example/', null)).toBe('https://games.example/#/online');
  });
  it('refuses app origins, cleartext, user information and caller-selected paths', () => {
    for (const input of [
      'https://tauri.localhost',
      'https://localhost',
      'http://games.example',
      'https://user@games.example',
      'https://games.example/private',
      'https://games.example?token=value',
    ]) {
      expect(() => onlineServerUrl(input, null)).toThrow();
    }
    expect(() => onlineServerUrl('https://games.example', '../account')).toThrow();
  });
});
