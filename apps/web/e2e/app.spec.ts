import { readFileSync } from 'node:fs';
import { devices, expect, test, type Page } from '@playwright/test';

// The About line shows the version of this web package (injected by vite.config.ts).
const appVersion = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
).version;

const drop = (page: Page, column: number) =>
  page.getByRole('button', { name: `Drop a disc in column ${column}`, exact: true }).click();

async function startLocalGame(page: Page) {
  await page.goto('/#/play/connect-four');
  await page.getByRole('radio', { name: 'Two players on this device' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByTestId('game-status')).toHaveText("Player 1's turn");
}

test.describe('language and direction', () => {
  test.use({ locale: 'fa-IR' });

  test('starts in Persian, right to left, and switches to English', async ({ page }) => {
    await page.goto('/#/games');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('بازی‌ها');
    await expect(page.getByRole('heading', { name: 'چهار در یک ردیف' })).toBeVisible();
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Games');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('shows Persian digits in Persian game text', async ({ page }) => {
    await page.goto('/#/play/connect-four');
    await page.getByRole('radio', { name: 'دو نفره روی همین دستگاه' }).click();
    await page.getByRole('button', { name: 'شروع بازی' }).click();
    await expect(page.getByTestId('game-status')).toHaveText('نوبت بازیکن ۱');
    await expect(page.getByRole('button', { name: 'انداختن مهره در ستون ۴' })).toBeVisible();
  });
});

test.describe('connect-four (English)', () => {
  test.use({ locale: 'en-US' });

  test('plays a pass-and-play game to a win', async ({ page }) => {
    await startLocalGame(page);
    for (const column of [4, 5, 4, 5, 4, 5, 4]) await drop(page, column);
    await expect(page.getByTestId('game-status')).toHaveText('Player 1 wins!');
    await expect(page.getByTestId('disc-3-3')).toHaveAttribute('data-seat', '0');
    const result = page.getByTestId('result-panel');
    await expect(result).toContainText('Player 1 lined up four in a row!');
    await page.getByRole('button', { name: 'فارسی', exact: true }).click();
    await expect(result).toContainText('بازیکن ۱ چهار مهره را در یک ردیف چید!');
    await expect(result).not.toContainText('{player}');
  });

  test('can be played with the keyboard', async ({ page }) => {
    await startLocalGame(page);
    await page.getByRole('button', { name: 'Drop a disc in column 1', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('disc-0-2')).toHaveAttribute('data-seat', '0');
    await page.keyboard.press('End');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('disc-0-6')).toHaveAttribute('data-seat', '1');
  });

  test('plays against the computer until the game ends', async ({ page }) => {
    await page.goto('/#/play/connect-four');
    await page.getByRole('radio', { name: 'Easy' }).click();
    await page.getByRole('button', { name: 'Start game' }).click();
    const status = page.getByTestId('game-status');
    const discs = page.locator('[data-testid^="disc-"]');
    const finished = /^(You win!|Computer wins\.|It's a draw\.)$/;
    await expect(status).toHaveText('Your turn');
    for (let move = 0; move < 21; move += 1) {
      const before = await discs.count();
      await page.locator('button[data-column][aria-disabled="false"]').first().click();
      // Settled when the computer has replied (two more discs) or the game is over. Waiting for
      // the transient "thinking" text instead would be racy: the reply can arrive within one poll.
      await expect
        .poll(
          async () => {
            const text = (await status.textContent()) ?? '';
            return finished.test(text) || ((await discs.count()) >= before + 2 && text === 'Your turn');
          },
          { timeout: 20_000 },
        )
        .toBe(true);
      if (finished.test((await status.textContent()) ?? '')) break;
    }
    await expect(status).toHaveText(finished);
  });

  test('resigning ends the game', async ({ page }) => {
    await startLocalGame(page);
    await page.getByRole('button', { name: 'Resign' }).click();
    await expect(page.getByTestId('game-status')).toHaveText('Player 1 resigned.');
  });

  test('marks whose turn it is and announces each move', async ({ page }) => {
    await startLocalGame(page);
    await expect(page.getByTestId('legend-0')).toHaveAttribute('aria-current', 'true');
    await expect(page.getByTestId('legend-1')).not.toHaveAttribute('aria-current', 'true');
    await drop(page, 2);
    await expect(page.getByTestId('legend-1')).toHaveAttribute('aria-current', 'true');
    await expect(page.getByTestId('move-announcement')).toHaveText('Player 1 dropped a disc in column 2.');
    await expect(page.getByTestId('game-status')).toHaveText("Player 2's turn");
  });

  test('ignores clicks on a full column', async ({ page }) => {
    await startLocalGame(page);
    for (let move = 0; move < 6; move += 1) await drop(page, 1);
    await expect(page.getByRole('button', { name: 'Column 1 is full' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    // aria-disabled buttons stay focusable for screen readers, so force a real click on it.
    await page.getByRole('button', { name: 'Column 1 is full' }).click({ force: true });
    await expect(page.getByTestId('game-status')).toHaveText("Player 1's turn");
    await expect(page.locator('button[data-column="0"]')).toHaveAttribute('data-discs', '6');
  });

  // Regression: a Tailwind @source wildcard that matched no files left the game's classes
  // uncompiled, so the column buttons sat under the board instead of covering its columns.
  test('column buttons cover the board columns', async ({ page }) => {
    await startLocalGame(page);
    const board = await page
      .getByRole('group', { name: 'Game board with 7 columns and 6 rows' })
      .boundingBox();
    expect(board).not.toBeNull();
    const { x, y, width, height } = board ?? { x: 0, y: 0, width: 0, height: 0 };
    for (let column = 0; column < 7; column += 1) {
      const button = await page.locator(`button[data-column="${column}"]`).boundingBox();
      expect(button).not.toBeNull();
      const box = button ?? { x: -1, y: -1, width: 0, height: 0 };
      expect(Math.abs(box.x - (x + (column * width) / 7))).toBeLessThanOrEqual(1.5);
      expect(Math.abs(box.y - y)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(box.width - width / 7)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(box.height - height)).toBeLessThanOrEqual(1.5);
    }
  });

  test('shows a clear message for an unknown game', async ({ page }) => {
    await page.goto('/#/play/no-such-game');
    await expect(page.getByRole('alert')).toContainText('This game does not exist.');
    await page.locator('main').getByRole('link', { name: 'Games' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Games');
  });
});

// Regressions at the Tauri default window size (1100×800): first the board pushed the game buttons
// below the fold, then the footer still made the page scroll by 18 px.
for (const locale of ['en-US', 'fa-IR']) {
  test.describe(`desktop window (${locale})`, () => {
    test.use({ locale, viewport: { width: 1100, height: 800 } });

    test('fits the whole game without scrolling', async ({ page }) => {
      await page.goto('/#/play/connect-four');
      await page.getByRole('radio').nth(1).click();
      await page.getByRole('button', { name: /^(Start game|شروع بازی)$/ }).click();
      await expect(page.locator('button[data-column="3"]')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
}

// Device emulation without switching the browser engine (Pixel 7 viewport, touch and user agent).
const { defaultBrowserType: _engine, ...pixel7 } = devices['Pixel 7'];

test.describe('mobile viewport', () => {
  test.use({ ...pixel7, locale: 'en-US' });

  test('fits the board and plays by touch', async ({ page }) => {
    await startLocalGame(page);
    const board = page.getByRole('group', { name: 'Game board with 7 columns and 6 rows' });
    const box = await board.boundingBox();
    expect(box?.width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
    await page.getByRole('button', { name: 'Drop a disc in column 4', exact: true }).tap();
    await expect(page.getByTestId('disc-0-3')).toBeVisible();
  });
});

test.describe('screenshots (fa/en × light/dark)', () => {
  for (const locale of ['fa-IR', 'en-US']) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`${locale} ${scheme}`, async ({ browser }, testInfo) => {
        // Reduced motion: the screenshot shows settled discs instead of a drop in flight.
        const context = await browser.newContext({
          locale,
          colorScheme: scheme,
          reducedMotion: 'reduce',
          viewport: { width: 1280, height: 900 },
        });
        const page = await context.newPage();
        await page.goto('/#/play/connect-four');
        await page.getByRole('radio').nth(1).click();
        await page
          .getByRole('button')
          .filter({ hasText: locale === 'fa-IR' ? 'شروع بازی' : 'Start game' })
          .click();
        for (const column of [3, 4, 3]) {
          await page.locator(`button[data-column="${column}"]`).click();
        }
        await expect(page.getByTestId('disc-1-3')).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath(`game-${locale}-${scheme}.png`), fullPage: true });
        await context.close();
      });
    }
  }
});

test('skip link keeps the current screen and diagnostics expose only support fields', async ({ page }) => {
  await page.goto('/#/settings');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await skip.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await expect(page).toHaveURL(/#\/settings$/);
  await page.getByRole('link', { name: 'About patriki' }).click();
  await expect(page.getByRole('textbox')).toHaveValue(
    new RegExp(
      `^patriki ${appVersion.replaceAll('.', '\\.')} \\| browser \\| en \\| (?:offline|network-present)$`,
    ),
  );
});
