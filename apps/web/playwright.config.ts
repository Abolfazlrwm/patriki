import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the production build (`vite preview`). Locally on Windows the
 * installed Microsoft Edge is used (PLAYWRIGHT_CHANNEL=msedge); CI installs Playwright's Chromium.
 */
const channel = process.env['PLAYWRIGHT_CHANNEL'];
const isCI = Boolean(process.env['CI']);
/** Must match `preview` in vite.config.ts (both read PATRIKI_PREVIEW_PORT, default 4317). */
const PREVIEW_URL = `http://127.0.0.1:${Number(process.env['PATRIKI_PREVIEW_PORT'] ?? 4317)}`;

const liveAccounts = process.env['TEST_AUTH_E2E'] === 'true';
const accountServer = {
  command: 'node ../server/dist/main.js',
  url: 'http://127.0.0.1:3317/health/ready',
  reuseExistingServer: false,
  timeout: 60_000,
  env: {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3317',
    DATABASE_URL:
      process.env['TEST_DATABASE_URL'] ??
      'postgresql://patriki:patriki-dev-only@127.0.0.1:55418/patriki_test',
    REDIS_URL: process.env['TEST_REDIS_URL'] ?? 'redis://127.0.0.1:56418/1',
    AUTH_JWT_SECRET: randomBytes(32).toString('hex'),
    AUTH_TEST_PASSWORD_MIN: '15',
    // Development guest sign-in lets the browser tests drive two online players without email.
    AUTH_DEV_GUEST_ENABLED: 'true',
  },
};
if (liveAccounts && new URL(accountServer.env.DATABASE_URL).pathname !== '/patriki_test') {
  throw new Error('Live browser tests require the isolated patriki_test database.');
}
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: PREVIEW_URL,
    trace: 'retain-on-failure',
    ...(channel ? { channel } : {}),
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) } }],
  // Never reuse a server that is already listening: an unrelated local app on the same port was
  // once picked up and tested instead of patriki. A busy port now fails loudly.
  webServer: [
    ...(liveAccounts ? [accountServer] : []),
    {
      command: 'corepack pnpm run preview',
      url: PREVIEW_URL,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
