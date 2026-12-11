import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

test.use({ trace: 'off' });

test('consenting public room, read-only viewer, ready/start and casual queue with independent accounts', async ({
  browser,
  baseURL,
}) => {
  test.skip(process.env['TEST_AUTH_E2E'] !== 'true', 'Requires the live test API with PostgreSQL and Redis.');
  test.setTimeout(100_000);
  if (!baseURL) throw new Error('Missing test site URL');
  const siteOrigin = new URL(baseURL).origin;
  const contexts: BrowserContext[] = [];
  const headers = { 'x-patriki-client': 'web' };
  async function openAccount(displayName: string) {
    const context = await browser.newContext({ baseURL: siteOrigin, locale: 'en-US' });
    contexts.push(context);
    const email = `${randomUUID()}@example.invalid`;
    const password = randomUUID();
    const registered = await context.request.post('/api/auth/register', {
      headers,
      data: { email, password, displayName },
    });
    expect(registered.status()).toBe(202);
    const login = await context.request.post('/api/auth/login', { headers, data: { email, password } });
    expect(login.status()).toBe(200);
    const identity: unknown = await login.json();
    if (
      !identity ||
      typeof identity !== 'object' ||
      !('token' in identity) ||
      typeof identity.token !== 'string'
    )
      throw new Error('No access token');
    const page = await context.newPage();
    await page.goto('/#/online/connect-four');
    const language = page.getByRole('navigation').locator('button[lang]');
    await expect(language).toBeVisible();
    if ((await language.getAttribute('lang')) === 'en') await language.click();
    await page.getByTestId('online-use-account').click();
    await expect(page.getByTestId('online-identity')).toContainText(displayName);
    return { page, context, token: identity.token };
  }
  async function ready(page: Page) {
    await page.getByRole('button', { name: 'Ready', exact: true }).click();
  }
  try {
    const host = await openAccount('Public host');
    const peer = await openAccount('Joining player');
    const viewer = await openAccount('Observer');
    await host.page.getByLabel('Room visibility').selectOption('public');
    await host.page.getByLabel('Wait for players to be ready').check();
    await host.page.getByLabel('Allow signed-in viewers').check();
    await host.page.getByTestId('online-create').click();
    const code = await host.page.getByTestId('online-room-code').innerText();
    const rooms = await host.context.request.get('/api/rooms/mine', {
      headers: { authorization: `Bearer ${host.token}` },
    });
    const body: unknown = await rooms.json();
    if (!body || typeof body !== 'object' || !('rooms' in body) || !Array.isArray(body.rooms)) {
      throw new Error('Invalid owned-room response');
    }
    let roomId: string | null = null;
    const entries: readonly unknown[] = body.rooms;
    for (const entry of entries) {
      if (
        entry &&
        typeof entry === 'object' &&
        'code' in entry &&
        entry.code === code.trim() &&
        'roomId' in entry &&
        typeof entry.roomId === 'string'
      ) {
        roomId = entry.roomId;
        break;
      }
    }
    if (!roomId) throw new Error('Missing owned room');
    await peer.page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await peer.page
      .locator('p')
      .filter({ hasText: code.trim() })
      .getByRole('button', { name: 'Join and allow viewers' })
      .click();
    await ready(host.page);
    await ready(peer.page);
    await host.page.getByRole('button', { name: 'Start match', exact: true }).click();
    await expect(host.page.getByTestId('online-connection')).toBeVisible();
    await expect(peer.page.getByTestId('online-connection')).toBeVisible();
    await viewer.page.getByRole('button', { name: 'Find matches open to viewers' }).click();
    await viewer.page.getByRole('button', { name: new RegExp(roomId.slice(-6)) }).click();
    const observedColumn = viewer.page.locator('button[data-column="3"]');
    await expect(observedColumn).toBeDisabled();
    await host.page.locator('button[data-column="3"]').click();
    await expect(observedColumn).toHaveAttribute('data-discs', '1');
    await host.page.getByTestId('online-resign').click();
    for (const player of [host.page, peer.page]) {
      await expect(player.getByTestId('result-panel')).toBeVisible();
      await player.getByTestId('online-back').click();
    }
    await host.page.getByRole('button', { name: 'Join casual queue' }).click();
    await expect(host.page.getByText('Waiting for an eligible opponent…')).toBeVisible();
    await peer.page.getByRole('button', { name: 'Join casual queue' }).click();
    for (const player of [host.page, peer.page])
      await expect(player.getByTestId('online-connection')).toBeVisible();
    await host.page.getByTestId('online-resign').click();
    await expect(peer.page.getByTestId('result-panel')).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
