// Smoke test for the built Windows desktop app in its real WebView2 (no WebDriver needed).
//
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9333'
//   Start-Process apps/desktop/src-tauri/target/release/patriki-desktop.exe
//   node apps/desktop/scripts/smoke-windows.mjs [screenshot.png]
//
// It connects over the Chrome DevTools Protocol, checks the shell and the capability lockdown,
// plays a few pass-and-play moves and saves a screenshot. Exit code 1 means a check failed.
/* global window, location, document -- used inside page.evaluate(), which runs in the WebView */
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const expectedVersion = JSON.parse(
  readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'),
).version;

const screenshotPath = process.argv[2];
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const failures = [];
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === undefined ? '' : `: ${detail}`}`);
  if (!ok) failures.push(name);
};

try {
  const page = browser.contexts()[0]?.pages()[0];
  if (!page) throw new Error('No WebView2 page found');
  await page.waitForSelector('h1', { timeout: 15_000 });

  const shell = await page.evaluate(async () => {
    const internals = window.__TAURI_INTERNALS__;
    const call = (command) =>
      internals.invoke(command).then(
        (value) => ({ ok: true, value }),
        (error) => ({ ok: false, value: String(error) }),
      );
    return {
      url: location.href,
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      heading: document.querySelector('h1')?.textContent ?? '',
      tauri: Boolean(internals),
      version: await call('plugin:app|version'),
      notGranted: await call('plugin:app|name'),
      userAgent: navigator.userAgent,
    };
  });
  console.log(JSON.stringify(shell, null, 2));
  check('runs inside the Tauri shell', shell.tauri);
  check(
    'serves the bundled web build (no dev server)',
    !shell.url.startsWith('http://127.0.0.1:5317'),
    shell.url,
  );
  check(
    'granted command works (app version)',
    shell.version.ok && shell.version.value === expectedVersion,
    JSON.stringify(shell.version),
  );
  check('command outside the capability is refused', !shell.notGranted.ok, shell.notGranted.value);
  check(
    'document direction matches the language',
    (shell.lang === 'fa') === (shell.dir === 'rtl'),
    `${shell.lang}/${shell.dir}`,
  );

  await page.evaluate(() => {
    location.hash = '#/account';
  });
  const unavailable = page.locator('main [role="status"]');
  await unavailable.waitFor();
  check(
    'native account entry stays disabled without verified credential storage',
    (await page.locator('main input').count()) === 0 &&
      /unavailable|در دسترس نیست/.test((await unavailable.textContent()) ?? ''),
  );
  await page.evaluate(() => {
    location.hash = '#/play/connect-four';
  });
  await page.getByRole('radio').nth(1).click();
  await page
    .locator('button.inline-flex, button')
    .filter({ hasText: /Start game|شروع بازی/ })
    .first()
    .click();
  for (const column of [3, 4, 3]) await page.locator(`button[data-column="${column}"]`).click();
  const discs = await page.locator('[data-testid^="disc-"]').count();
  check('pass-and-play moves are rendered', discs === 3, `${discs} discs`);
  if (screenshotPath) {
    // Let the 0.35 s drop animation of the last disc finish so the screenshot shows the board at rest.
    await page.waitForTimeout(500);
    await page.screenshot({ path: screenshotPath });
    console.log(`Screenshot: ${screenshotPath}`);
  }
} finally {
  // Disconnects from the WebView only; the app keeps running until it is closed.
  await browser.close();
}
process.exit(failures.length === 0 ? 0 : 1);
