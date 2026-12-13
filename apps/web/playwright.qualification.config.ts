import { defineConfig } from '@playwright/test';

const origin = process.env['PATRIKI_ORIGIN'];
const home = process.env['QA_BROWSER_HOME'];
if (!origin || !/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !home) {
  throw new Error('Use the isolated loopback HTTPS qualification workflow');
}

export default defineConfig({
  testDir: './qualification',
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 150_000,
  expect: { timeout: 12_000 },
  reporter: 'list',
  use: {
    baseURL: origin,
    locale: 'en-US',
    ignoreHTTPSErrors: false,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
    // The CA is trusted only by this disposable browser home, not the user's or runner's OS.
    launchOptions: {
      env: {
        ...process.env,
        HOME: home,
        XDG_CONFIG_HOME: `${home}/.config`,
        XDG_CACHE_HOME: `${home}/.cache`,
      },
    },
  },
});
