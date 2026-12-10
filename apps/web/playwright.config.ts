import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the production build (`vite preview`). Locally on Windows the
 * installed Microsoft Edge is used (PLAYWRIGHT_CHANNEL=msedge); CI installs Playwright's Chromium.
 */
const channel = process.env['PLAYWRIGHT_CHANNEL'];
const isCI = Boolean(process.env['CI']);
/** Must match `preview` in vite.config.ts. */
const PREVIEW_URL = 'http://127.0.0.1:4317';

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
  webServer: {
    command: 'corepack pnpm run preview',
    url: PREVIEW_URL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
