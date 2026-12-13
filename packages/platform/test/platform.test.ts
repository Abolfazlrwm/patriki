import { describe, expect, it } from 'vitest';
import { browserLan, detectOs, unavailableSecureStorage } from '../src/index.js';

describe('platform adapters', () => {
  it('detects operating systems from the user agent', () => {
    expect(detectOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(detectOs('Mozilla/5.0 (Linux; Android 16; Pixel 9)')).toBe('android');
    expect(detectOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)')).toBe('macos');
    expect(detectOs('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux');
  });

  it('reports browser LAN limits instead of pretending', () => {
    expect(browserLan('https:').join.available).toBe(false);
    expect(browserLan('http:').join.available).toBe(false); // No plaintext downgrade from pinned TLS.
    expect(browserLan('http:').host.available).toBe(false);
  });

  it('rejects secure-storage use when unavailable', async () => {
    const storage = unavailableSecureStorage('not here');
    expect(storage.available).toBe(false);
    await expect(storage.get('token')).rejects.toThrow('Secure storage is not available: not here');
  });
});
