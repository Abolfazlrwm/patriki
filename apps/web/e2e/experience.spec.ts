import { randomUUID } from 'node:crypto';
import type * as Instruments from '../src/experience/instruments';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

test.use({ trace: 'off', locale: 'en-US' });

async function playFour(page: Page) {
  await page.goto('/#/play/connect-four');
  await page.getByRole('radio').nth(1).click();
  await page.getByTestId('start-game').click();
  await expect(page.getByTestId('game-status')).toBeVisible();
}

test('music and motion preferences survive reload; system motion wins; active game actions never wait for a transition', async ({
  page,
}) => {
  await page.goto('/#/settings');
  await page.getByLabel('Background music', { exact: true }).check();
  const master = page.getByRole('slider', { name: 'Master volume' });
  await master.press('Home');
  await master.press('ArrowRight');
  await page.getByLabel('Mute all audio', { exact: true }).check();
  await page.getByLabel('Decorative animations', { exact: true }).uncheck();
  await page.getByRole('radio', { name: 'Ocean', exact: true }).click();
  await page.reload();
  await expect(master).toHaveValue('1');
  await expect(page.getByLabel('Background music', { exact: true })).toBeChecked();
  await expect(page.getByLabel('Mute all audio', { exact: true })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-finish', 'ocean');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByLabel('Decorative animations', { exact: true }).check();
  await playFour(page);
  await page.locator('button[data-column="3"]').click();
  await expect(page.getByTestId('disc-0-3')).toHaveCount(1);
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  expect(await page.getByTestId('disc-0-3').evaluate((node) => node.getAnimations().length)).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'on');
  // Pause only a decorative effect in this context. The game is not allowed to wait for it.
  await page.evaluate(() => {
    const native = Element.prototype.animate;
    Element.prototype.animate = function (...args: Parameters<Element['animate']>) {
      const animation = native.apply(this, args);
      if (this.getAttribute('data-testid') === 'disc-0-4') animation.pause();
      return animation;
    };
  });
  await page.locator('button[data-column="4"]').click();
  await expect
    .poll(() =>
      page
        .getByTestId('disc-0-4')
        .evaluate((node) => node.getAnimations().some((a) => a.playState === 'paused')),
    )
    .toBe(true);
  await page.locator('button[data-column="3"]').click();
  await expect(page.getByTestId('disc-1-3')).toHaveAttribute('data-seat', '0');
  await expect.poll(() => page.locator('.board-ornament').count()).toBe(0);
  await expect
    .poll(() => page.getByTestId('disc-0-4').evaluate((node) => node.getAnimations().length))
    .toBe(0);
  await page.getByTestId('exit-game').click();
  await page.getByTestId('nav-games').click();
  await expect(page.locator('[data-game-surface]')).toHaveCount(0);
  await expect(page.locator('.screen-enter')).toHaveCount(1);
  await expect
    .poll(() =>
      page
        .locator('.screen-enter')
        .evaluate((node) => node.getAnimations().filter((a) => a.playState === 'running').length),
    )
    .toBe(0);
});

test('real Web Audio starts after a gesture, switches loops once and stops on game end', async ({ page }) => {
  // Observe actual scheduled sources, not the director's desired state. No substitute audio device.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    const stop = AudioBufferSourceNode.prototype.stop;
    const scheduled = new Set<AudioBufferSourceNode>();
    let lastStop = 0;
    let loops = 0;
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, duration?: number) {
      start.call(this, when, offset, duration);
      if (!this.loop || !this.buffer) return;
      const evidence = document.documentElement.dataset;
      if (scheduled.size > 0 || when < lastStop) evidence['overlap'] = 'yes';
      scheduled.add(this);
      const samples = this.buffer.getChannelData(0);
      let peak = 0;
      for (const point of samples) peak = Math.max(peak, Math.abs(point));
      if (!(peak > 0.01 && peak < 1) || samples[0] !== 0 || samples.at(-1) !== 0)
        evidence['invalidLoop'] = 'yes';
      evidence['trackSeconds'] = String(Math.round(this.buffer.duration));
      evidence['started'] = String(++loops);
    };
    AudioBufferSourceNode.prototype.stop = function (when = 0) {
      stop.call(this, when);
      if (!scheduled.delete(this)) return;
      lastStop = when;
      document.documentElement.dataset['stopped'] = String(loops);
    };
  });
  await page.goto('/#/settings');
  const music = page.getByLabel('Background music', { exact: true });
  await music.check();
  const doc = page.locator('html');
  await expect(doc).toHaveAttribute('data-started', '1');
  await page.reload();
  await expect(music).toBeChecked();
  await expect(doc).not.toHaveAttribute('data-started');
  await page.getByRole('button', { name: 'Preview sound' }).click();
  await expect(doc).toHaveAttribute('data-started', '1');
  const theme = await doc.getAttribute('data-track-seconds');
  await playFour(page);
  await expect(doc).toHaveAttribute('data-stopped', '1');
  await expect(doc).toHaveAttribute('data-started', '2');
  expect(await doc.getAttribute('data-track-seconds')).not.toEqual(theme);
  await page.locator('button[data-column="2"]').click();
  await expect(page.getByTestId('disc-0-2')).toBeVisible();
  await page.getByTestId('resign').click();
  await expect(page.getByTestId('result-panel')).toBeVisible();
  await expect(doc).toHaveAttribute('data-stopped', '2');
  await page.getByTestId('play-again').click();
  await expect(doc).toHaveAttribute('data-started', '3');
  await expect(doc).not.toHaveAttribute('data-invalid-loop');
  await expect(doc).not.toHaveAttribute('data-overlap');
  await expect(page.getByTestId('game-status')).toHaveText("Player 1's turn");
  await page.getByTestId('exit-game').click();
  await expect(page.getByTestId('game-record')).toContainText('1 game, 0 won, 0 lost, 0 drawn');
  await expect(doc).toHaveAttribute('data-started', '4');
  await expect(doc).toHaveAttribute('data-track-seconds', theme ?? '');
  await expect(doc).not.toHaveAttribute('data-overlap');
});

test('both themes keep status text readable on all three surfaces and on filled buttons', async ({
  page,
}) => {
  await page.goto('/#/settings');
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('radio', { name: theme, exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
    const measurements = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      const luminance = (role: string) => {
        // CSS minification shortens e.g. #ffffff to #fff. Resolve the actual sRGB
        // channels in either spelling; missing, invalid and translucent values still fail.
        const value = style.getPropertyValue(`--${role}`).trim();
        const hex = /^#[0-9a-f]{3}$/i.test(value)
          ? '#' + Array.from(value.slice(1), (digit) => digit.repeat(2)).join('')
          : value;
        if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Missing sRGB token: ${role}`);
        const channel = (offset: number) => {
          const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
      };
      const ratios: Record<string, number> = {};
      function measure(fg: string, bg: string) {
        const a = luminance(fg);
        const b = luminance(bg);
        ratios[`${fg}/${bg}`] = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      }
      for (const bg of ['background', 'surface', 'surface-raised']) {
        for (const fg of [
          'foreground',
          'muted-foreground',
          'primary',
          'warning',
          'info',
          'destructive',
          'success',
        ])
          measure(fg, bg);
      }
      for (const fill of ['primary', 'destructive', 'accent']) measure(`${fill}-foreground`, fill);
      return ratios;
    });
    for (const [pair, value] of Object.entries(measurements))
      expect(value, `${theme}: ${pair}`).toBeGreaterThanOrEqual(4.5);
  }
});

test('Persian compact picker remains visible, restores focus, displays all local art and does not advance the board', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await playFour(page);
  await page.getByRole('button', { name: 'فارسی', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const quick = page.getByRole('button', { name: 'واکنش‌های سریع', exact: true });
  await quick.click();
  const panel = page.getByRole('dialog');
  await expect(panel).toBeVisible();
  const bounds = await panel.boundingBox();
  expect(bounds).not.toBeNull();
  if (!bounds) throw new Error('No reaction dialog');
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(844);
  await page.keyboard.press('Escape');
  await expect(quick).toBeFocused();
  await quick.click();
  await panel.getByRole('button', { name: 'استیکرهای ناری', exact: true }).click();
  await expect(panel.locator('svg[data-sticker]')).toHaveCount(28);
  await expect(panel.getByRole('button', { name: 'جشن‌ها', exact: true })).toHaveCount(1);
  await expect(panel.getByRole('button', { name: 'جشن بگیریم', exact: true })).toHaveCount(1);
  await panel.getByRole('button', { name: 'بازی خوبی بود', exact: true }).click();
  await expect(page.locator('.reaction-flash [data-sticker="good-game"]')).toBeVisible();
  await expect(page.locator('.reaction-flash')).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator('[data-testid^="disc-"]')).toHaveCount(0);
  await expect(page.locator('.reaction-flash')).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0);
});

test('two accepted friends exchange emoji, stickers and reactions in their own feed and a live room', async ({
  browser,
  baseURL,
}) => {
  test.skip(process.env['TEST_AUTH_E2E'] !== 'true', 'Requires the live services fixture.');
  test.setTimeout(100_000);
  if (!baseURL) throw new Error('Missing loopback preview');
  const origin = new URL(baseURL).origin;
  const contexts: BrowserContext[] = [];
  async function player(displayName: string) {
    const context = await browser.newContext({ baseURL: origin, locale: 'en-US' });
    contexts.push(context);
    const email = `${randomUUID()}@example.invalid`,
      password = randomUUID();
    const headers = { 'x-patriki-client': 'web' };
    const creation = await context.request.post('/api/auth/register', {
      headers,
      data: { displayName, email, password },
    });
    expect(creation.status()).toBe(202);
    const page = await context.newPage();
    await page.goto('/#/account');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const signed = await response;
    expect(signed.status()).toBe(200);
    const identity: unknown = await signed.json();
    if (
      !identity ||
      typeof identity !== 'object' ||
      !('token' in identity) ||
      typeof identity.token !== 'string' ||
      !('userId' in identity) ||
      typeof identity.userId !== 'string'
    )
      throw new Error('No authorized test identity');
    const authorized = { ...headers, authorization: `Bearer ${identity.token}` };
    const prefs = await context.request.post('/api/social/me', {
      headers: authorized,
      data: { username: `u${randomUUID().slice(0, 9).replace('-', '')}`, discoverable: true },
    });
    expect(prefs.status()).toBe(200);
    return {
      page,
      id: identity.userId,
      friend: async (peer: string, action: 'request' | 'accept') => {
        const result = await context.request.post('/api/social/friends', {
          headers: authorized,
          data: { peer, action },
        });
        expect(result.status()).toBe(204);
      },
    };
  }
  try {
    const a = await player('Mina'),
      b = await player('Kian');
    await a.friend(b.id, 'request');
    await b.friend(a.id, 'accept');
    for (const [page, name] of [
      [a.page, 'Kian'],
      [b.page, 'Mina'],
    ] as const) {
      await page.getByRole('button', { name: 'Profile and friends', exact: true }).click();
      await page
        .getByRole('region', { name: 'Chat', exact: true })
        .getByRole('button', { name, exact: true })
        .click();
    }
    await a.page.getByLabel('Message', { exact: true }).fill('درود ');
    await a.page.getByRole('button', { name: 'Add emoji or sticker' }).click();
    await a.page.getByRole('dialog').getByRole('button', { name: 'Smile', exact: true }).click();
    await a.page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(b.page.locator('.message-feed')).toContainText('درود 😊');
    await b.page.getByRole('button', { name: 'React to this message' }).click();
    await b.page.getByRole('dialog').getByRole('button', { name: 'Heart', exact: true }).click();
    await expect(a.page.locator('.bubble-actions')).toContainText('Heart · 1');
    await a.page.getByRole('button', { name: 'Add emoji or sticker' }).click();
    await a.page.getByRole('dialog').getByRole('button', { name: 'Nari stickers' }).click();
    await a.page.getByRole('dialog').getByRole('button', { name: 'Hello', exact: true }).click();
    await expect(b.page.locator('.message-feed [data-sticker="hello"]')).toBeVisible();
    for (const page of [a.page, b.page]) {
      await page.goto('/#/online/connect-four');
      await page.getByTestId('online-use-account').click();
      await expect(page.getByTestId('online-identity')).toBeVisible();
    }
    await a.page.getByTestId('rank-board').locator('summary').click();
    await expect(a.page.getByTestId('rank-board').locator('table,.pavilion-empty')).toBeVisible();
    await a.page.getByTestId('online-create').click();
    const code = (await a.page.getByTestId('online-room-code').innerText()).trim();
    await b.page.getByTestId('online-code').fill(code);
    await b.page.getByTestId('online-join').click();
    await expect(a.page.getByTestId('online-connection')).toBeVisible();
    await b.page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(b.page.locator('html')).toHaveAttribute('data-motion', 'off');
    await a.page.getByRole('button', { name: 'Quick reactions', exact: true }).click();
    await a.page.getByRole('dialog').getByRole('button', { name: 'Nice move', exact: true }).click();
    await expect(b.page.getByTestId('room-chat').locator('[data-sticker="nice-move"]')).toBeVisible();
    for (const page of [a.page, b.page]) await expect(page.locator('[data-testid^="disc-"]')).toHaveCount(0);
    await a.page.locator('button[data-column="2"]').click();
    for (const page of [a.page, b.page])
      await expect(page.getByTestId('disc-0-2')).toHaveAttribute('data-seat', '0');
    expect(await b.page.getByTestId('disc-0-2').evaluate((node) => node.getAnimations().length)).toBe(0);
    await b.page.getByTestId('online-resign').click();
    for (const page of [a.page, b.page])
      await expect(page.getByTestId('result-panel')).toContainText('Result confirmed by the server.');
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});

test('the celebration filter and the sticker have different accessible names', async ({ page }) => {
  await playFour(page);
  await page.getByRole('button', { name: 'Quick reactions', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Nari stickers', exact: true }).click();
  const sticker = dialog.getByRole('button', { name: 'Celebrate', exact: true });
  await expect(sticker).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Celebrations', exact: true }).click();
  await expect(dialog.locator('svg[data-sticker]')).toHaveCount(4);
  await sticker.click();
  await expect(page.locator('.reaction-flash [data-sticker="confetti"]')).toBeInViewport();
  await expect(page.locator('[data-testid^="disc-"]')).toHaveCount(0);
});

test('placement shuffle animates only its own noninteractive anchor and respects motion preferences', async ({
  page,
}) => {
  await page.goto('/#/play/battleship');
  await page.getByTestId('start-game').click();
  const shuffle = page.getByTestId('battleship-shuffle');
  await expect(shuffle).toBeEnabled();
  const fleet = page.locator('[data-testid^="battleship-own-"]');
  const labels = () => fleet.evaluateAll((cells) => cells.map((c) => c.getAttribute('aria-label')));
  await page.evaluate(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args: Parameters<Element['animate']>) {
      if (
        this.matches('.board-ornament.ornament-gentle') &&
        this.closest('[data-game-surface="battleship"]')
      ) {
        const html = document.documentElement.dataset;
        html['placementRings'] = String(Number(html['placementRings'] ?? 0) + 1);
        html['ringInput'] = getComputedStyle(this).pointerEvents;
      }
      return animate.apply(this, args);
    };
  });
  const before = await labels();
  await shuffle.click();
  await expect.poll(labels).not.toEqual(before);
  await expect(page.locator('html')).toHaveAttribute('data-placement-rings', '1');
  await expect(page.locator('html')).toHaveAttribute('data-ring-input', 'none');
  await expect(page.locator('.board-ornament')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  const next = await labels();
  await shuffle.click();
  await expect.poll(labels).not.toEqual(next);
  await expect(page.locator('html')).toHaveAttribute('data-placement-rings', '1');
});

test('all nine loops and all 21 cues render with finite samples, headroom and quiet boundaries', async ({
  page,
}) => {
  await page.goto('/#/settings');
  const settings = page.getByTestId('audio-settings');
  await expect(settings.getByLabel('Background music', { exact: true })).not.toBeChecked();
  const script = /\/assets\/instruments-[^/]+\.js$/;
  const loaded = page.waitForResponse((response) => script.test(response.url()) && response.ok());
  await settings.getByRole('button', { name: 'Preview sound' }).click();
  const url = (await loaded).url();
  expect(new URL(url).origin).toBe(new URL(page.url()).origin);
  // Exercise the production lazy chunk in Chromium. This does not measure audible quality.
  const summary = await page.evaluate(async (asset) => {
    function isSynth(value: unknown): value is typeof Instruments {
      return (
        typeof value === 'object' &&
        value !== null &&
        'renderScore' in value &&
        typeof value.renderScore === 'function' &&
        'synthEffect' in value &&
        typeof value.synthEffect === 'function'
      );
    }
    const instruments: unknown = await import(asset);
    if (!isSynth(instruments)) throw new Error('Production audio module did not export its synthesizers');
    const tracks = [
      'pavilion',
      'table',
      'strategy',
      'cards',
      'arcade',
      'puzzle',
      'party',
      'gravity',
      'dice',
    ] as const;
    const cues = [
      'tap',
      'open',
      'join',
      'notice',
      'sticker',
      'move',
      'drop',
      'capture',
      'check',
      'flip',
      'roll',
      'deal',
      'card',
      'score',
      'impact',
      'puzzle',
      'reject',
      'begin',
      'win',
      'lose',
      'draw',
    ] as const;
    function measure(id: string, buffer: AudioBuffer) {
      const values = buffer.getChannelData(0);
      let peak = 0;
      let energy = 0;
      for (const value of values) {
        if (!Number.isFinite(value)) throw new Error(`Invalid audio buffer: ${id}`);
        peak = Math.max(peak, Math.abs(value));
        energy += value * value;
      }
      return { id, peak, rms: Math.sqrt(energy / values.length), first: values[0], last: values.at(-1) };
    }
    const metrics = [];
    for (const id of tracks) metrics.push(measure(`track:${id}`, await instruments.renderScore(id)));
    for (const id of cues) {
      const context = new OfflineAudioContext(1, 44100, 44100);
      instruments.synthEffect(context, context.destination, id, () => undefined);
      metrics.push(measure(`cue:${id}`, await context.startRendering()));
    }
    return metrics;
  }, url);
  // A track and an effect legitimately share the name "puzzle".
  expect(summary.filter((row) => row.id.startsWith('track:'))).toHaveLength(9);
  expect(summary.filter((row) => row.id.startsWith('cue:'))).toHaveLength(21);
  expect(new Set(summary.map((row) => row.id)).size).toBe(30);
  for (const metric of summary) {
    expect(metric.rms, metric.id).toBeGreaterThan(0.0001);
    expect(metric.peak, metric.id).toBeLessThan(1);
    expect(metric.first, metric.id).toBe(0);
    expect(metric.last, metric.id).toBe(0);
  }
});
