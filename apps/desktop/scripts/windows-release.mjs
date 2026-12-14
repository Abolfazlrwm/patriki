/* global location, document -- inside page.evaluate only */
// Windows-only test driver. Starts only the named patriki build and an isolated WebView profile.
// No debug switch or port is included in a shipped shortcut. No credentials are written to output.
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { get as httpGet } from 'node:http';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, expect } from '@playwright/test';
import { readProfileMarkers } from './webview2-readiness.mjs';

const mode = process.argv[2];
const MODES = ['installed', 'lab', 'upgrade-before', 'upgrade-after', 'integrity-probe'];
if (process.platform !== 'win32' || !MODES.includes(mode))
  throw new Error(`Expected one of ${MODES.join(', ')} on Windows`);
const root = process.cwd();
const testShell = process.env.PATRIKI_QA_PS ?? 'powershell.exe';
mkdirSync(join(root, '.cache'), { recursive: true });
// The expected version comes from the Tauri configuration, so a release bump needs no test edits.
const appVersion = JSON.parse(
  readFileSync(join(root, 'apps', 'desktop', 'src-tauri', 'tauri.conf.json'), 'utf8'),
).version;
const aboutLine = (version) => new RegExp(`^patriki ${version.replaceAll('.', '\\.')} \\| tauri \\| fa \\|`);
// The installed copy lives in a test folder (overridable, for example to test a non-ASCII path).
const installDir = process.env.PATRIKI_INSTALL_DIR ?? join(root, '.cache', 'windows-install-check');
const exe =
  mode === 'lab' ? join(root, '.cache', 'patriki-account-lab.exe') : join(installDir, 'patriki-desktop.exe');
if (!existsSync(exe)) throw new Error('Build or install the requested executable first');
// Upgrade checks reuse one WebView profile across the old and the new version.
const upgradeProfile = process.env.PATRIKI_UPGRADE_PROFILE;
if (mode.startsWith('upgrade') && !upgradeProfile) throw new Error('Set PATRIKI_UPGRADE_PROFILE');
const profile = mode.startsWith('upgrade')
  ? upgradeProfile
  : mkdtempSync(join(root, '.cache', 'windows-profile-'));
if (
  mode === 'integrity-probe' &&
  (process.env.GITHUB_ACTIONS !== 'true' || process.env.RUNNER_ENVIRONMENT !== 'github-hosted')
) {
  throw new Error('The diagnostic control launch belongs only on a disposable hosted runner');
}
let observed = false;
let attachedEndpoint;
function reachable(record, hostname) {
  return new Promise((resolveReady) => {
    // Direct, loopback-only, bounded reads. Do not follow a redirect or attach to a
    // random port from a previous launch; the browser identity must match our own UDF.
    const req = httpGet({ host: hostname, port: record.port, path: '/json/version', agent: false }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('error', () => resolveReady(false));
      res.on('data', (chunk) => {
        body += chunk;
        if (body.length > 16384) req.destroy(new Error('Unexpected discovery response'));
      });
      res.on('end', () => {
        try {
          const url = new URL(JSON.parse(body).webSocketDebuggerUrl);
          resolveReady(
            res.statusCode === 200 &&
              url.protocol === 'ws:' &&
              Number(url.port) === record.port &&
              url.pathname === record.pathname,
          );
        } catch {
          resolveReady(false);
        }
      });
    });
    req.on('error', () => resolveReady(false));
    req.setTimeout(600, () => req.destroy(new Error('Discovery read timeout')));
  });
}

function observeWebview(record, started) {
  if (!active?.pid || active.exitCode !== null) return;
  const elapsedMs = Date.now() - started;
  const state = execFileSync(
    testShell,
    [
      '-NoProfile',
      '-NonInteractive',
      '-File',
      join(root, 'apps/desktop/scripts/webview2-observation.ps1'),
      '-AppPid',
      String(active.pid),
      '-Port',
      '0',
      '-BoundPort',
      String(record?.port ?? 0),
    ],
    { encoding: 'utf8', timeout: 20_000, env: { ...process.env, PATRIKI_OBSERVE_PROFILE: profile } },
  );
  console.log(
    'WV2_READINESS',
    JSON.stringify({
      mode,
      reached: !!record,
      elapsedMs,
      endpointFamily: record?.hostname === '::1' ? 'IPv6' : record ? 'IPv4' : null,
      executableSha256: createHash('sha256').update(readFileSync(exe)).digest('hex'),
      ...JSON.parse(state.trim()),
    }),
  );
  observed = true;
}
let active;
let browser;
let service;
let code;
const check = (label) => console.log(`PASS ${label}`);
async function launch(requirePersian = false, keepLanguage = false) {
  const stale = new Set(readProfileMarkers(profile).map((record) => record.pathname));
  const started = Date.now();
  active = spawn(exe, [], {
    cwd: profile,
    stdio: 'ignore',
    env: {
      ...process.env,
      PATRIKI_ACCOUNT_QA_SLOT: '1',
      WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=0',
    },
  });
  const deadline = started + (mode === 'integrity-probe' ? 6000 : 75_000);
  attachedEndpoint = undefined;
  while (Date.now() < deadline && !attachedEndpoint) {
    if (active.exitCode !== null)
      throw new Error(`App exited before WebView startup (code ${active.exitCode})`);
    for (const record of readProfileMarkers(profile)) {
      if (stale.has(record.pathname)) continue;
      for (const hostname of ['127.0.0.1', '::1']) {
        if (await reachable(record, hostname)) {
          attachedEndpoint = { ...record, hostname };
          break;
        }
      }
      if (attachedEndpoint) break;
    }
    if (!attachedEndpoint) await sleep(120);
  }
  if (!observed || !attachedEndpoint) observeWebview(attachedEndpoint, started);
  if (mode === 'integrity-probe') return null;
  if (!attachedEndpoint)
    throw new Error(
      'Installed process did not publish a reachable, fresh WebView2 endpoint inside the isolated profile.',
    );
  const address = attachedEndpoint.hostname === '::1' ? '[::1]' : '127.0.0.1';
  browser = await chromium.connectOverCDP(
    `ws://${address}:${attachedEndpoint.port}${attachedEndpoint.pathname}`,
  );
  const page = browser.contexts()[0].pages()[0];
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(new URL(page.url()).origin).toBe('http://tauri.localhost');
  if (requirePersian) await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
  if (!keepLanguage && (await page.locator('html').getAttribute('lang')) !== 'en')
    await page.getByRole('button', { name: 'English' }).click();
  return page;
}
async function stop() {
  if (browser) {
    await browser.close();
    browser = undefined;
  }
  if (active && active.exitCode === null && !active.signalCode) {
    const done = once(active, 'exit');
    const closed = execFileSync(
      testShell,
      ['-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${active.pid}).CloseMainWindow()`],
      { encoding: 'utf8' },
    ).trim();
    if (closed !== 'True') {
      active.kill();
      await done;
      throw new Error('Normal window close was refused');
    }
    const deadline = setTimeout(() => active?.kill(), 8000);
    try {
      await done;
    } finally {
      clearTimeout(deadline);
    }
    if (active.signalCode) throw new Error('Desktop process did not close normally');
  }
  active = undefined;
  if (attachedEndpoint) {
    const deadline = Date.now() + 10_000;
    while (await reachable(attachedEndpoint, attachedEndpoint.hostname)) {
      if (Date.now() >= deadline)
        throw new Error(
          'The previous WebView2 instance retained the test profile after normal app shutdown.',
        );
      await sleep(150);
    }
    attachedEndpoint = undefined;
  }
}
const goto = (page, route) =>
  page.evaluate((path) => {
    location.hash = path;
  }, route);
async function installed() {
  const page = await launch();
  await expect(page.getByRole('link', { name: 'Online account' })).toHaveCount(0);
  await page.getByRole('button', { name: 'فارسی' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('link', { name: 'دربارهٔ پاتریکی' }).click();
  await expect(page.getByRole('textbox')).toHaveValue(aboutLine(appVersion));
  await stop();
  // Check stored language before normalizing the second launch to English.
  const fresh = await launch(true);
  await goto(fresh, '/account');
  await expect(fresh.locator('main input')).toHaveCount(0);
  await expect(fresh.locator('main [role=status]')).toBeVisible();
  check('installed startup, Persian, restart persistence, diagnostics and closed account gate');
  // Resize only this launched top-level window, without enabling a Tauri window-management capability.
  execFileSync(testShell, [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `Add-Type -Name Bounds -Namespace PatrikiTest -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr w, IntPtr after,int x,int y,int cx,int cy,uint flags);'; if (-not [PatrikiTest.Bounds]::SetWindowPos((Get-Process -Id ${active.pid}).MainWindowHandle,[IntPtr]::Zero,0,0,800,600,22)) {exit 1}`,
  ]);
  await expect
    .poll(() =>
      fresh.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    )
    .toBe(true);
  check('actual 800 by 600 Windows window has no horizontal clipping');
  await goto(fresh, '/play/connect-four');
  await fresh.getByRole('radio', { name: 'Two players on this device' }).click();
  await fresh.getByRole('button', { name: 'Start game' }).click();
  const discs = fresh.locator('[data-testid^="disc-"]');
  const status = fresh.getByTestId('game-status');
  async function play(columns) {
    for (let i = 0; i < columns.length; i++) {
      await fresh.locator(`button[data-column="${columns[i]}"]`).click();
      await expect(discs).toHaveCount(i + 1);
    }
  }
  await play([0, 1, 0, 1, 0, 1, 0]);
  await expect(status).toHaveText('Player 1 wins!');
  await fresh.emulateMedia({ reducedMotion: 'reduce' });
  await fresh.screenshot({ path: join(root, '.cache', 'installed-windows-board.png') });
  await fresh.getByRole('button', { name: 'Play again' }).click();
  await play([
    0, 1, 0, 1, 0, 1, 2, 3, 2, 3, 2, 3, 4, 5, 4, 5, 4, 5, 6, 6, 6, 6, 6, 6, 1, 0, 1, 0, 1, 0, 3, 2, 3, 2, 3,
    2, 5, 4, 5, 4, 5, 4,
  ]);
  await expect(status).toHaveText("It's a draw.");
  await expect(fresh.getByTestId('result-panel')).toBeVisible();
  await fresh.getByRole('button', { name: 'Change settings', exact: true }).click();
  await fresh.getByRole('radio', { name: 'Against the computer' }).click();
  await fresh.getByRole('button', { name: 'Start game' }).click();
  const start = performance.now();
  const column = fresh.locator('button[data-column="3"]');
  await column.focus();
  await fresh.keyboard.press('Enter');
  await expect(discs).toHaveCount(2, { timeout: 15000 });
  check(
    `keyboard play and worker AI reply (${Math.round(performance.now() - start)} ms including automation)`,
  );
  await fresh.getByRole('button', { name: 'Resign' }).click();
  await expect(status).toHaveText('You resigned.');
  await fresh.getByRole('link', { name: 'Home', exact: true }).click();
  await expect(fresh.getByRole('heading', { name: 'Featured', exact: true })).toBeVisible();
  // Connecting is opt-in: no server prefilled, no remote credentials solicited in the privileged shell.
  await fresh.getByTestId('nav-online').click();
  await expect(fresh.locator('input[name=origin]')).toHaveValue('');
  await expect(fresh.locator('input[type=password]')).toHaveCount(0);
  await fresh.locator('input[name=origin]').fill('http://example.invalid');
  await fresh.getByRole('button', { name: 'Open server window' }).click();
  await expect(fresh.getByRole('status')).toContainText('Use an HTTPS origin');
  await fresh.getByTestId('nav-games').click();
  await expect(fresh.locator('[data-testid^="game-card-"]')).toHaveCount(30);
  await fresh.getByTestId('catalog-search').fill('backgammon');
  await expect(fresh.locator('[data-testid^="game-card-"]')).toHaveCount(1);
  for (const id of [
    'backgammon',
    'chess',
    'ludo',
    'battleship',
    'dominoes',
    'hangman',
    'go',
    'hearts',
    'klondike',
    'snake',
    'breakout',
  ]) {
    await goto(fresh, `/play/${id}`);
    await fresh.getByTestId('start-game').click();
    await expect(fresh.getByTestId('game-status')).toBeVisible();
    await expect(fresh.locator('main [role="alert"]')).toHaveCount(0);
    await fresh.getByTestId('exit-game').click();
    await expect(fresh.getByTestId('start-game')).toBeVisible();
  }
  check(
    'catalog of 30 games, search, opt-in server picker with no default host, and eleven more games launched',
  );
  await goto(fresh, '/');
  await fresh.context().setOffline(true);
  await expect(fresh.getByRole('status').filter({ hasText: 'You are offline' })).toBeVisible();
  await goto(fresh, '/play/connect-four');
  await fresh.getByRole('button', { name: 'Start game' }).click();
  await fresh.locator('button[data-column="2"]').click();
  await expect(discs).toHaveCount(2, { timeout: 15000 });
  await fresh.context().setOffline(false);
  check(
    'two seats, win, terminal restart, full-board draw, resignation, navigation and WebView network-offline play',
  );
}
async function lab() {
  const { createApp } = await import('../../server/dist/app.js');
  const { loadConfig } = await import('../../server/dist/config/config.js');
  const { ResetMailer } = await import('../../server/dist/auth/reset-mailer.js');
  const db =
    process.env.TEST_DATABASE_URL ?? 'postgresql://patriki:patriki-dev-only@127.0.0.1:55418/patriki_test';
  if (new URL(db).pathname !== '/patriki_test') throw new Error('Isolated test database required');
  service = await createApp(
    loadConfig({
      NODE_ENV: 'test',
      DATABASE_URL: db,
      REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:56418/1',
      AUTH_JWT_SECRET: randomUUID(),
      AUTH_TEST_PASSWORD_MIN: '15',
    }),
    { logger: false },
  );
  const email = `${randomUUID()}@example.invalid`;
  const mail = service.get(ResetMailer);
  Object.defineProperty(mail, 'configured', { value: true });
  mail.send = (recipient, value) => {
    if (recipient !== email) throw new Error('Not a test recipient');
    code = value;
    return Promise.resolve();
  };
  await service.listen(3317, '127.0.0.1');
  let page = await launch();
  const button = (name) => page.getByRole('button', { name, exact: true });
  const submit = () => button('Continue').click();
  const status = () => page.locator('main [role=status]');
  const password = randomUUID();
  const newPassword = randomUUID();
  async function login(pass) {
    await button('Sign in').click();
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(pass);
    await submit();
    await expect(status()).toHaveText('You are signed in.');
  }
  await page.getByRole('link', { name: 'Online account' }).click();
  await button('Create account').click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Display name').fill('آوا');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await submit();
  await expect(status()).toContainText('Registration request processed');
  await login(password);
  await stop();
  page = await launch();
  await goto(page, '/account');
  await button('Renew session').click();
  await expect(status()).toHaveText('You are signed in.');
  check('controlled desktop registration, sign-in and native renewal after process restart');
  await button('Sign out').click();
  await expect(status()).toContainText('Signed out on this device');
  await button('Renew session').click();
  await expect(status()).toContainText('session has expired');
  await button('Request reset code').click();
  await page.getByLabel('Email address').fill(email);
  await submit();
  await expect(status()).toContainText('check its inbox');
  await expect.poll(() => typeof code).toBe('string');
  await page.getByLabel('Recovery code from your email').fill(code);
  await page.getByLabel('Password', { exact: true }).fill(newPassword);
  await submit();
  await expect(status()).toContainText('Password changed');
  await login(newPassword);
  await service.close();
  service = undefined;
  await button('Sign out').click();
  await expect(status()).toContainText('could not be confirmed');
  await button('Renew session').click();
  await expect(status()).toContainText('session has expired');
  check('logout, controlled recovery, new password, network failure and local credential clearing');
}
// Favorites and local statistics exist since 0.3.0; older versions only store settings.
const oldVersion = process.env.PATRIKI_OLD_VERSION ?? '0.2.0';
const hasPavilion = oldVersion === '0.7.0';
const hasAppearance = oldVersion === '0.5.0' || hasPavilion;
const oldHasProgress = !/^0\.[0-2]\./.test(oldVersion);
/** Exercise actual settings, not a seed written directly into WebView storage. */
async function assertPavilion(page) {
  await expect(page.getByRole('radio', { name: 'Ocean', exact: true })).toBeChecked();
  await expect(page.getByLabel('Decorative animations', { exact: true })).not.toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await expect(page.getByRole('slider', { name: 'Master volume' })).toHaveValue('1');
  await expect(page.getByLabel('Mute all audio', { exact: true })).toBeChecked();
  await expect(page.getByLabel('Background music', { exact: true })).toBeChecked();
  await expect(page.getByLabel('Sound effects', { exact: true })).not.toBeChecked();
  await expect(page.getByLabel('Mute music for this game', { exact: true })).toBeChecked();
}

/**
 * Old version: store a favorite and a finished game (0.3.0 and later), choose Persian (a stored
 * setting) and confirm the old version number.
 */
async function upgradeBefore() {
  const page = await launch(false, true);
  if (oldHasProgress) {
    if ((await page.locator('html').getAttribute('lang')) !== 'en')
      await page.getByRole('button', { name: 'English' }).click();
    if (hasAppearance) {
      await goto(page, '/settings');
      await page.getByRole('radio', { name: 'Dark', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      if (hasPavilion) {
        await page.getByLabel('Mute all audio', { exact: true }).check();
        await page.getByLabel('Background music', { exact: true }).check();
        await page.getByLabel('Sound effects', { exact: true }).uncheck();
        await page.getByLabel('Mute music for this game', { exact: true }).check();
        await page.getByLabel('Decorative animations', { exact: true }).uncheck();
        await page.getByRole('radio', { name: 'Ocean', exact: true }).click();
        const master = page.getByRole('slider', { name: 'Master volume' });
        await master.press('Home');
        await master.press('ArrowRight');
        await assertPavilion(page);
        check('0.7.0 stored custom table, reduced motion and independent audio choices');
      }
    }
    await goto(page, '/games');
    await page.getByTestId('favorite-hex').click();
    await expect(page.getByTestId('favorite-hex')).toHaveAttribute('aria-pressed', 'true');
    await goto(page, '/play/tic-tac-toe');
    await expect(page.getByTestId('start-game')).toBeVisible();
    await page.getByRole('radio', { name: 'Against the computer', exact: true }).click();
    await page.getByTestId('start-game').click();
    await page.getByTestId('resign').click();
    await expect(page.getByTestId('result-panel')).toBeVisible();
    await page.getByTestId('change-settings').click();
    await expect(page.getByTestId('game-record')).toContainText('1 game, 0 won, 1 lost, 0 drawn');
    check(`old version ${oldVersion}: Hex marked as favorite and a lost Tic-Tac-Toe game recorded`);
  }
  if ((await page.locator('html').getAttribute('lang')) !== 'fa')
    await page.getByRole('button', { name: 'فارسی' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await goto(page, '/about');
  await expect(page.getByRole('textbox')).toHaveValue(aboutLine(oldVersion));
  check(`old version ${oldVersion} installed, Persian chosen`);
}
/** New version over the old one: the stored language survives, the new build runs, and a favorite is kept. */
async function upgradeAfter() {
  const page = await launch(true, true);
  await goto(page, '/about');
  await expect(page.getByRole('textbox')).toHaveValue(aboutLine(appVersion));
  if (oldHasProgress) {
    await goto(page, '/games');
    await expect(page.getByTestId('favorite-hex')).toHaveAttribute('aria-pressed', 'true');
    await goto(page, '/play/tic-tac-toe');
    // Persian UI: "1 game, 0 won, 1 lost, 0 drawn" with Persian or Latin digits.
    await expect(page.getByTestId('game-record')).toContainText(/[1۱] بازی، [0۰] برد، [1۱] باخت، [0۰] مساوی/);
    await goto(page, '/');
    await expect(page.getByTestId('home-results-list').locator('li')).toHaveCount(1);
    check(`upgrade kept the ${oldVersion} favorite, the game record and the recent result`);
  }
  await goto(page, '/games');
  await expect(page.locator('[data-testid^="game-card-"]')).toHaveCount(30);
  if (hasAppearance) {
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await goto(page, '/settings');
    await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
    if (hasPavilion) {
      await assertPavilion(page);
    } else {
      const mute = page.getByLabel('Mute all audio', { exact: true });
      await expect(mute).not.toBeChecked();
      await mute.check();
    }
    await page.getByTestId('nav-lan').click();
    await expect(page.getByRole('button', { name: 'Create LAN room', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'فارسی', exact: true }).click();
    await goto(page, '/games');
    check(`${oldVersion} dark mode preserved, LAN entry and audio preferences available`);
  }
  await page.getByTestId('favorite-go').click();
  await expect(page.getByTestId('favorite-go')).toHaveAttribute('aria-pressed', 'true');
  await stop();
  const again = await launch(true, true);
  if (hasAppearance) {
    await expect(again.locator('html')).toHaveAttribute('data-theme', 'dark');
    await again.getByRole('button', { name: 'English', exact: true }).click();
    await goto(again, '/settings');
    await expect(again.getByLabel('Mute all audio', { exact: true })).toBeChecked();
    if (hasPavilion) {
      await assertPavilion(again);
      check('0.7.0 table, motion, volume, effects, mute and per-game music survived upgrade and restart');
    }
    await again.getByRole('button', { name: 'فارسی', exact: true }).click();
    check('mute preference persisted through WebView restart');
  }
  await goto(again, '/games');
  await expect(again.getByTestId('favorite-go')).toHaveAttribute('aria-pressed', 'true');
  await goto(again, '/play/go');
  await again.getByTestId('start-game').click();
  await again.getByTestId('go-point-40').click();
  await expect(again.locator('[data-testid^="go-point-"][data-value="1"]')).toHaveCount(1, {
    timeout: 15000,
  });
  check(
    `upgrade kept the Persian setting, runs ${appVersion} with 30 games, keeps a new favorite and the Go AI replies`,
  );
}
try {
  if (mode === 'integrity-probe') await launch();
  else if (mode === 'lab') await lab();
  else if (mode === 'upgrade-before') await upgradeBefore();
  else if (mode === 'upgrade-after') await upgradeAfter();
  else await installed();
} finally {
  await stop();
  if (service) await service.close();
}
