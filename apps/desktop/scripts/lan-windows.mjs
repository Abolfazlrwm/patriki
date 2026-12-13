// Windows-only UI qualification using two copies of the actual built executable and two empty
// WebView2 profiles. No injected bridge, account, external endpoint, app settings or test token.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, expect } from '@playwright/test';

const ip = process.env.PATRIKI_LAN_HOST_IP;
if (process.platform !== 'win32' || !ip) throw new Error('Choose a private test adapter on Windows');
const exe = process.env.PATRIKI_INSTALL_DIR
  ? join(process.env.PATRIKI_INSTALL_DIR, 'patriki-desktop.exe')
  : resolve('apps/desktop/src-tauri/target/release/patriki-desktop.exe');
if (!existsSync(exe)) throw new Error('Build the desktop executable first');
mkdirSync(resolve('.cache'), { recursive: true });
const participants = [];
async function launch(name) {
  const profile = mkdtempSync(resolve('.cache', 'lan-webview-'));
  const child = spawn(exe, [], {
    cwd: profile,
    stdio: 'ignore',
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=0',
    },
  });
  const participant = { child, profile };
  participants.push(participant);
  const until = Date.now() + 40000;
  while (Date.now() < until && !participant.browser) {
    if (child.exitCode !== null) throw new Error('Test application exited before presenting its UI');
    for (const file of [
      join(profile, 'EBWebView', 'DevToolsActivePort'),
      join(profile, 'DevToolsActivePort'),
    ]) {
      if (!existsSync(file)) continue;
      const [port, path] = readFileSync(file, 'utf8').trim().split(/\r?\n/);
      if (!/^\d{1,5}$/.test(port) || !/^\/devtools\/browser\/[a-zA-Z0-9-]+$/.test(path)) continue;
      for (const local of ['127.0.0.1', '[::1]']) {
        try {
          const metadata = await fetch(`http://${local}:${port}/json/version`, {
            redirect: 'error',
            signal: AbortSignal.timeout(650),
          });
          const endpoint = new URL((await metadata.json()).webSocketDebuggerUrl);
          if (endpoint.protocol === 'ws:' && endpoint.port === port && endpoint.pathname === path) {
            participant.browser = await chromium.connectOverCDP(`ws://${local}:${port}${path}`);
            break;
          }
        } catch {
          /* Only accept a reachable endpoint belonging to this new profile. */
        }
      }
      if (participant.browser) break;
    }
    if (!participant.browser) await sleep(100);
  }
  if (!participant.browser) throw new Error('New isolated WebView2 profile did not become ready');
  const page = participant.browser.contexts()[0].pages()[0];
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  assert.equal(new URL(page.url()).origin, 'http://tauri.localhost');
  if ((await page.locator('html').getAttribute('lang')) !== 'en')
    await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('link', { name: 'Local Network', exact: true }).click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  // WebView label text can include a wrapped select's options. Scope to the named
  // combobox and prove that the specific interface really exists and is selected.
  const adapter = page.getByRole('combobox', { name: /^Wi-Fi or hotspot interface/ });
  await expect(adapter).toBeVisible();
  await expect
    .poll(() => adapter.locator('option').evaluateAll((nodes) => nodes.map((node) => node.value)))
    .toContain(ip);
  await adapter.selectOption(ip);
  await expect(adapter).toHaveValue(ip);
  return page;
}
async function start(host, guest, qr) {
  await host.getByRole('button', { name: 'Create LAN room', exact: true }).click();
  const field = host.getByLabel('Local invitation text', { exact: true });
  await expect(field).toBeVisible();
  if (qr) {
    await expect
      .poll(async () =>
        host
          .locator('canvas[role=img]')
          .evaluate((canvas) => canvas.width === canvas.height && canvas.width > 100),
      )
      .toBe(true);
    const data = await host.locator('canvas[role=img]').evaluate((canvas) => canvas.toDataURL('image/png'));
    await guest.locator('input[type=file]').setInputFiles({
      name: 'room.png',
      mimeType: 'image/png',
      buffer: Buffer.from(data.split(',')[1], 'base64'),
    });
  } else {
    const invitation = (await field.inputValue()).split('/');
    await guest.getByLabel('Host IPv4 address', { exact: true }).fill(invitation[1]);
    await guest.getByLabel('Port', { exact: true }).fill(invitation[2]);
    await guest
      .getByLabel('Pairing code from the host', { exact: true })
      .fill(await host.locator('code[dir=ltr]').innerText());
    await guest.getByRole('button', { name: 'Join by IP and pairing code', exact: true }).click();
  }
  await guest.getByRole('button', { name: 'Ready', exact: true }).click();
  await host.getByRole('button', { name: 'Start match', exact: true }).click();
  for (const page of [host, guest]) await expect(page.locator('[data-column="3"]')).toBeVisible();
}
async function win(host, guest) {
  for (const [turn, column] of [3, 4, 3, 4, 3, 4, 3].entries()) {
    const page = turn % 2 ? guest : host;
    await page.locator(`[data-column="${column}"]`).click();
    const boards = [];
    for (const client of [host, guest]) {
      const pieces = client.locator('[data-testid^="disc-"]');
      await expect(pieces).toHaveCount(turn + 1);
      boards.push(
        await pieces.evaluateAll((nodes) =>
          nodes.map((node) => `${node.dataset.testid}:${node.dataset.seat}`).sort(),
        ),
      );
    }
    assert.deepEqual(boards[0], boards[1]);
  }
  for (const page of [host, guest])
    await expect(
      page.getByText('Result decided by the local host. No online rating change.', { exact: true }),
    ).toBeVisible();
}
async function stop(participant) {
  await participant.browser?.close();
  const { child, profile } = participant;
  if (child.exitCode === null && !child.signalCode) {
    const done = once(child, 'exit');
    execFileSync(
      process.env.PATRIKI_QA_PS ?? 'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${child.pid}).CloseMainWindow()`],
      { stdio: 'ignore' },
    );
    const timer = setTimeout(() => child.kill(), 8000);
    try {
      await done;
    } finally {
      clearTimeout(timer);
    }
    if (child.signalCode) throw new Error('Test process did not exit normally');
  }
  assert.equal(child.exitCode, 0, 'Native client did not exit cleanly');
  // WebView2 processes can still hold their own cache after the app has exited.
  // Retry only sharing failures, on this exact mkdtemp directory, without blocking
  // shutdown of the other client or following paths supplied by the application.
  for (let attempt = 0; ; attempt++) {
    try {
      await rm(profile, { recursive: true, force: true });
      break;
    } catch (error) {
      if (attempt >= 7 || !['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY'].includes(error.code)) throw error;
      await sleep(200 * (attempt + 1));
    }
  }
  assert.equal(existsSync(profile), false, 'Temporary profile was not removed');
}
let cleanupFailed;
try {
  const host = await launch('Host QA');
  const guest = await launch('Guest QA');
  await start(host, guest, false);
  for (const page of [host, guest]) {
    await page.context().setOffline(true);
    await expect.poll(() => page.evaluate(() => !navigator.onLine)).toBe(true);
  }
  // This is not a turn. Verify a guest can cheer while the host is to move without
  // changing either board. The next seven moves must still agree in both WebViews.
  await guest.getByRole('button', { name: 'Quick reactions', exact: true }).click();
  await guest.getByRole('dialog').getByRole('button', { name: 'Nice move', exact: true }).click();
  const received = host.getByTestId('lan-reaction');
  await expect(received.locator('[data-sticker="nice-move"]')).toBeVisible();
  await expect(received).toContainText('Guest QA');
  await expect(received).toBeInViewport({ ratio: 0.99 });
  for (const page of [host, guest]) {
    await expect(page.locator('[data-testid^="disc-"]')).toHaveCount(0);
  }
  console.log('PASS guest sticker reached the host without advancing the LAN board');
  await win(host, guest);
  for (const page of [host, guest]) await page.context().setOffline(false);
  await host.getByRole('button', { name: 'Close room for everyone', exact: true }).click();
  await expect(guest.getByRole('button', { name: 'Create LAN room', exact: true })).toBeVisible();
  console.log(
    'PASS two genuine Windows Tauri processes on one machine: typed pairing, seven agreed board updates and terminal result with both WebViews offline',
  );
  await start(host, guest, true);
  await win(host, guest);
  await host.getByRole('button', { name: 'Close room for everyone', exact: true }).click();
  await expect(guest.getByRole('button', { name: 'Create LAN room', exact: true })).toBeVisible();
  console.log(
    'PASS displayed native QR image admitted second native client, full match and controlled host exit (not a physical camera test)',
  );
} finally {
  const stopped = await Promise.allSettled(participants.map(stop));
  cleanupFailed = stopped.some((result) => result.status === 'rejected');
  for (const result of stopped) {
    if (result.status === 'rejected')
      console.error('Private test cleanup failed:', result.reason?.code ?? result.reason?.name);
  }
}

if (cleanupFailed) throw new Error('Check the private test process/profile cleanup');
