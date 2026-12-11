import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { io } from 'socket.io-client';
import type { ServerMessage } from '@patriki/protocol';

const evidenceDir = process.env['PATRIKI_SECRETS_DIR'];
const site = process.env['PATRIKI_ORIGIN'];
if (!evidenceDir || !site || !/^https:\/\/127\.0\.0\.1:\d+$/.test(site))
  throw new Error('Isolated HTTPS fixture required');
const origin = new URL(site).origin;
const credentialsDir = resolve(evidenceDir);
const ca = readFileSync(resolve(credentialsDir, 'ca.crt'), 'utf8');

function record(message: string) {
  process.stdout.write(`${message}\n`);
}

function deliveredCode(user: 'alice' | 'bob') {
  // Each unprivileged reader sees only its own password and the public TLS CA. There
  // is no mail volume, application endpoint or database credential in either reader.
  const projectRoot = resolve(import.meta.dirname, '../../..');
  const answer = spawnSync(
    'docker',
    [
      'compose',
      '-f',
      'infrastructure/docker/compose.online.yml',
      '-f',
      'tools/release/online-qualification/compose.qualification.yml',
      '-p',
      'patriki-ci-online',
      'exec',
      '-T',
      `inbox-${user}`,
      'python3',
      '/qualification/read-mailbox.py',
      user,
    ],
    { cwd: projectRoot, stdio: ['ignore', 'pipe', 'pipe'], timeout: 55_000 },
  );
  const code = answer.stdout?.toString('ascii');
  if (answer.status !== 0 || !code || !/^[a-zA-Z0-9_-]{43}$/.test(code)) {
    const reason = answer.stderr?.toString('utf8').match(/IMAPS stage [a-z]+: [A-Za-z]+(?: errno=[0-9]+)?/);
    throw new Error(`No delivered mailbox proof (${reason?.[0] ?? 'reader did not complete'})`);
  }
  return code;
}

async function account(context: BrowserContext, user: 'alice' | 'bob') {
  const page = await context.newPage();
  const address = `${user}@patriki-qa.test`;
  const chosen = randomUUID();
  await page.goto('/#/account');
  expect(await page.evaluate(() => window.isSecureContext && window.location.protocol === 'https:')).toBe(
    true,
  );
  const toggle = page.getByRole('navigation').locator('button[lang]');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('lang')) === 'en') await toggle.click();
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.getByLabel('Email address').fill(address);
  await page.getByLabel('Display name').fill(user === 'alice' ? 'Player A' : 'Player B');
  await page.getByLabel('Password', { exact: true }).fill(chosen);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Registration request processed');
  const unverified = await context.request.post('/api/auth/login', {
    headers: { 'x-patriki-client': 'web' },
    data: { email: address, password: chosen },
  });
  expect(unverified.status()).toBe(401);
  await page.getByRole('button', { name: 'Verify email and choose password', exact: true }).click();
  const finalPassword = randomUUID();
  await page.getByLabel('Verification code from your email').fill(deliveredCode(user));
  await page.getByLabel('Password', { exact: true }).fill(finalPassword);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Email verified');
  await page.getByLabel('Email address').fill(address);
  await page.getByLabel('Password', { exact: true }).fill(finalPassword);
  const signed = page.waitForResponse(
    (r) => r.url() === `${origin}/api/auth/login` && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const response = await signed;
  expect(response.status()).toBe(200);
  const body: unknown = await response.json();
  if (!body || typeof body !== 'object' || !('token' in body) || typeof body.token !== 'string')
    throw new Error('Missing authenticated session');
  await expect(page.getByRole('status')).toHaveText('You are signed in.');
  await page.goto('/#/online/connect-four');
  await page.getByTestId('online-use-account').click();
  await expect(page.getByTestId('online-identity')).toBeVisible();
  return { page, context, token: body.token };
}

type Player = Awaited<ReturnType<typeof account>>;
async function activeSession(player: Player) {
  const r = await player.context.request.get('/api/rooms/mine', {
    headers: { authorization: `Bearer ${player.token}` },
  });
  expect(r.status()).toBe(200);
  const body: unknown = await r.json();
  if (!body || typeof body !== 'object' || !('rooms' in body) || !Array.isArray(body.rooms))
    throw new Error('No room list');
  const rows: readonly unknown[] = body.rooms;
  for (const room of rows) {
    if (
      room &&
      typeof room === 'object' &&
      'sessionId' in room &&
      typeof room.sessionId === 'string' &&
      /^[0-9a-f-]{36}$/.test(room.sessionId)
    )
      return room.sessionId;
  }
  throw new Error('No active session');
}

async function board(page: Page) {
  return page
    .locator('[data-testid^="disc-"]')
    .evaluateAll((discs) =>
      discs.map((disc) => `${disc.getAttribute('data-testid')}:${disc.getAttribute('data-seat')}`).sort(),
    );
}
async function sameBoard(players: [Player, Player], count: number) {
  for (const player of players)
    await expect(player.page.locator('[data-testid^="disc-"]')).toHaveCount(count);
  expect(await board(players[0].page)).toEqual(await board(players[1].page));
}

async function firstMoveAndRetry(player: Player, sessionId: string) {
  // A companion socket belonging to the same test player exercises a normal lost-ACK retry.
  const socket = io(`${origin}/play`, {
    transports: ['websocket'],
    auth: { token: player.token },
    ca,
    reconnection: false,
    forceNew: true,
  });
  const events: ServerMessage[] = [];
  socket.on('message', (message: ServerMessage) => events.push(message));
  try {
    socket.emit('message', { t: 'session.join', d: { sessionId } });
    await expect.poll(() => events.some((e) => e.t === 'session.snapshot')).toBe(true);
    const badId = randomUUID();
    socket.emit('message', {
      t: 'session.action',
      d: { sessionId, actionId: badId, baseSeq: 0, action: { type: 'drop', column: 7 } },
    });
    await expect
      .poll(() => events.some((e) => e.t === 'session.reject' && e.d.actionId === badId))
      .toBe(true);
    const actionId = randomUUID();
    const command = {
      t: 'session.action',
      d: { sessionId, actionId, baseSeq: 0, action: { type: 'drop', column: 3 } },
    };
    for (const count of [1, 2]) {
      socket.emit('message', command);
      await expect
        .poll(
          () =>
            events.filter((e) => e.t === 'session.ack' && e.d.actionId === actionId && e.d.seq === 1).length,
        )
        .toBe(count);
    }
  } finally {
    socket.close();
  }
}

async function winningGame(players: [Player, Player], alreadyPlayed: number) {
  const columns = [3, 4, 3, 4, 3, 4, 3];
  for (const [turn, column] of columns.entries()) {
    if (turn < alreadyPlayed) continue;
    const actor = turn % 2 === 0 ? players[0] : players[1];
    const target = actor.page.locator(`button[data-column="${column}"]`);
    await expect(target).toHaveAttribute('aria-disabled', 'false');
    await target.click();
    await sameBoard(players, turn + 1);
  }
  for (const player of players)
    await expect(player.page.getByTestId('result-panel')).toContainText('Result confirmed by the server.');
}

test('verified private mailboxes, two HTTPS clients, authoritative public and ranked games', async ({
  browser,
}) => {
  const contexts: BrowserContext[] = [];
  try {
    const options = { baseURL: origin, locale: 'en-US', ignoreHTTPSErrors: false };
    const first = await browser.newContext(options);
    contexts.push(first);
    const second = await browser.newContext(options);
    contexts.push(second);
    const alice = await account(first, 'alice');
    const bob = await account(second, 'bob');
    record(
      'PASS two independent SMTP deliveries retrieved via authenticated IMAPS; unverified login refused; both UI logins verified',
    );
    await alice.page.getByLabel('Room visibility').selectOption('public');
    await alice.page.getByLabel('Wait for players to be ready').check();
    await alice.page.getByTestId('online-create').click();
    const roomCode = (await alice.page.getByTestId('online-room-code').innerText()).trim();
    await bob.page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await bob.page
      .locator('p')
      .filter({ hasText: roomCode })
      .getByRole('button', { name: 'Join', exact: true })
      .click();
    for (const player of [alice, bob])
      await player.page.getByRole('button', { name: 'Ready', exact: true }).click();
    await alice.page.getByRole('button', { name: 'Start match', exact: true }).click();
    for (const player of [alice, bob])
      await expect(player.page.getByTestId('online-connection')).toBeVisible();
    const publicSession = await activeSession(alice);
    expect(await activeSession(bob)).toBe(publicSession);
    await firstMoveAndRetry(alice, publicSession);
    await sameBoard([alice, bob], 1);
    await winningGame([alice, bob], 1);
    record(
      'PASS public room, both ready, legal moves, invalid-column rejection, one move for two acknowledgements, identical boards and final result',
    );
    for (const player of [alice, bob]) await player.page.getByTestId('online-back').click();
    await alice.page.getByRole('button', { name: 'Join ranked queue' }).click();
    await expect(alice.page.getByText('Waiting for an eligible opponent…')).toBeVisible();
    await bob.page.getByRole('button', { name: 'Join ranked queue' }).click();
    for (const player of [alice, bob])
      await expect(player.page.getByTestId('online-connection')).toBeVisible();
    const rankedSession = await activeSession(alice);
    expect(await activeSession(bob)).toBe(rankedSession);
    expect(rankedSession).not.toBe(publicSession);
    await expect
      .poll(
        async () =>
          Number(await alice.page.locator('button[data-column="3"]').isEnabled()) +
          Number(await bob.page.locator('button[data-column="3"]').isEnabled()),
      )
      .toBe(1);
    const seats: [Player, Player] = (await alice.page.locator('button[data-column="3"]').isEnabled())
      ? [alice, bob]
      : [bob, alice];
    await seats[0].page.locator('button[data-column="3"]').click();
    await sameBoard(seats, 1);
    // Close the actual foreground game page: its socket disappears. Reopen from the same
    // user's own active rooms, never by restoring a client-supplied seat or result.
    await seats[1].page.close();
    await expect(
      seats[0].page.getByText('Your opponent lost the connection.', { exact: false }),
    ).toBeVisible();
    seats[1].page = await seats[1].context.newPage();
    await seats[1].page.goto('/#/online/connect-four');
    await seats[1].page.getByTestId('online-use-account').click();
    const recovery = seats[1].page.getByRole('heading', { name: 'Resume your room' });
    await expect(recovery).toBeVisible();
    await recovery
      .locator('..')
      .getByRole('button', { name: /Four in a Row/ })
      .click();
    await expect(seats[1].page.getByTestId('online-connection')).toBeVisible();
    expect(await activeSession(seats[1])).toBe(rankedSession);
    await sameBoard(seats, 1);
    await winningGame(seats, 1);
    writeFileSync(resolve(credentialsDir, 'qualified-sessions'), `${publicSession}\n${rankedSession}\n`, {
      mode: 0o600,
      flag: 'wx',
    });
    record(
      'PASS same-account recovery from a closed client, identical restored board and completed ranked match',
    );
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
