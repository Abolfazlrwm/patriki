import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config/config.js';

const valid = {
  DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/patriki',
  REDIS_URL: 'redis://127.0.0.1:6379',
  AUTH_JWT_SECRET: 'a-very-long-development-secret-0123456789',
};

describe('server configuration', () => {
  it('applies safe defaults', () => {
    const config = loadConfig(valid);
    expect(config.env).toBe('development');
    expect(config.host).toBe('127.0.0.1');
    expect(config.port).toBe(3317);
    expect(config.auth.devGuestEnabled).toBe(false);
    expect(config.corsOrigins).toEqual([]);
  });

  it('names missing or invalid variables without echoing secret values', () => {
    const attempt = () => loadConfig({ ...valid, AUTH_JWT_SECRET: 'short-secret-value' });
    expect(attempt).toThrow(ConfigError);
    expect(attempt).toThrow(/AUTH_JWT_SECRET: must be at least 32 characters/);
    expect(attempt).not.toThrow(/short-secret-value/);
    expect(() => loadConfig({ ...valid, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });

  it('refuses the development guest sign-in in production', () => {
    expect(() => loadConfig({ ...valid, NODE_ENV: 'production', AUTH_DEV_GUEST_ENABLED: 'true' })).toThrow(
      /must not be enabled in production/,
    );
    expect(loadConfig({ ...valid, NODE_ENV: 'production' }).auth.devGuestEnabled).toBe(false);
  });

  it('accepts exact origins, including app schemes, and rejects wildcards and paths', () => {
    expect(
      loadConfig({ ...valid, CORS_ORIGINS: 'https://app.example, tauri://localhost' }).corsOrigins,
    ).toEqual(['https://app.example', 'tauri://localhost']);
    for (const origins of ['*', 'https://app.example/', 'https://app.example/path', 'not an origin']) {
      expect(() => loadConfig({ ...valid, CORS_ORIGINS: origins }), origins).toThrow(/CORS_ORIGINS/);
    }
  });
});

it('trusts no forwarding proxy by default and accepts only explicit IP literals', () => {
  expect(loadConfig(valid).trustedProxyIps).toEqual([]);
  expect(loadConfig({ ...valid, TRUSTED_PROXY_IPS: '127.0.0.2,::1' }).trustedProxyIps).toEqual([
    '127.0.0.2',
    '::1',
  ]);
  for (const value of ['true', '*', '1', '10.0.0.0/8'])
    expect(() => loadConfig({ ...valid, TRUSTED_PROXY_IPS: value })).toThrow(/TRUSTED_PROXY_IPS/);
});
