import { expect, test, type Page } from '@playwright/test';

const GAMES = [
  'backgammon',
  'battleship',
  'breakout',
  'checkers',
  'chess',
  'connect-four',
  'crazy-eights',
  'dominoes',
  'dots-and-boxes',
  'freecell',
  'go',
  'gomoku',
  'hangman',
  'hearts',
  'hex',
  'klondike',
  'ludo',
  'mancala',
  'mastermind',
  'memory-match',
  'merge-2048',
  'minesweeper',
  'nim',
  'quoridor',
  'reversi',
  'rock-paper-scissors',
  'snake',
  'sudoku',
  'tic-tac-toe',
  'tron',
];
/** Games that start in single-player mode (no player strip). */
const SOLO_FIRST = new Set([
  'breakout',
  'freecell',
  'klondike',
  'mastermind',
  'memory-match',
  'merge-2048',
  'minesweeper',
  'snake',
  'sudoku',
]);

const cards = (page: Page) => page.locator('[data-testid^="game-card-"]');

test.describe('catalog (English)', () => {
  test.use({ locale: 'en-US' });

  test('lists all 30 games with true facts and filters by category', async ({ page }) => {
    await page.goto('/#/games');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Games');
    await expect(cards(page)).toHaveCount(GAMES.length);
    const ludo = page.getByTestId('game-card-ludo');
    await expect(ludo).toContainText('2–4 players');
    await expect(ludo).not.toContainText('Online');
    await expect(page.getByTestId('game-card-chess')).toContainText('Online');
    await expect(page.getByTestId('game-card-hangman')).not.toContainText('vs computer');

    await page.getByTestId('category-party').click();
    await expect(page.getByTestId('category-party')).toHaveAttribute('aria-pressed', 'true');
    const party = await cards(page).evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('data-testid')),
    );
    expect(party.sort()).toEqual(
      [
        'battleship',
        'crazy-eights',
        'dominoes',
        'hangman',
        'ludo',
        'mastermind',
        'memory-match',
        'rock-paper-scissors',
        'snake',
        'tron',
      ].map((id) => `game-card-${id}`),
    );
    await page.getByTestId('category-all').click();
    await expect(cards(page)).toHaveCount(GAMES.length);
  });

  test('searches by name and description and offers a way out of an empty result', async ({ page }) => {
    await page.goto('/#/games');
    await page.getByTestId('catalog-search').fill('kings');
    await expect(cards(page)).toHaveCount(1);
    await expect(page.getByTestId('game-card-chess')).toBeVisible();
    await page.getByTestId('catalog-search').fill('zzzz');
    await expect(cards(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear search and filters' }).click();
    await expect(cards(page)).toHaveCount(GAMES.length);
  });

  test('every game opens, starts, shows its board and exits back to its setup', async ({ page }) => {
    test.setTimeout(240_000);
    for (const id of GAMES) {
      await page.goto(`/#/play/${id}`);
      await page.getByTestId('start-game').click();
      await expect(page.getByTestId('game-status')).toBeVisible();
      await expect(page.getByTestId('player-strip')).toHaveCount(SOLO_FIRST.has(id) ? 0 : 1);
      await expect(page.locator('main [role="alert"]')).toHaveCount(0);
      await page.getByTestId('exit-game').click();
      await expect(page.getByTestId('start-game')).toBeVisible();
    }
  });

  test('plays tic-tac-toe against the computer to a result, then plays again and leaves', async ({
    page,
  }) => {
    await page.goto('/#/play/tic-tac-toe');
    await page.getByRole('radio', { name: 'Easy' }).click();
    await page.getByTestId('start-game').click();
    for (let move = 0; move < 5; move += 1) {
      if (await page.getByTestId('result-panel').isVisible()) break;
      await expect(page.getByTestId('game-status')).toHaveText(
        /^(Your turn|You win!|Computer wins\.|It's a draw\.)$/,
      );
      if (await page.getByTestId('result-panel').isVisible()) break;
      await page.locator('[data-testid^="ttt-"][data-enabled="true"]').first().click();
      await expect
        .poll(
          async () =>
            (await page.getByTestId('result-panel').isVisible()) ||
            (await page.getByTestId('game-status').textContent()) === 'Your turn',
          {
            timeout: 15_000,
          },
        )
        .toBe(true);
    }
    await expect(page.getByTestId('result-panel')).toBeVisible();
    await expect(page.getByTestId('result-panel')).toBeFocused();
    await page.getByTestId('play-again').click();
    await expect(page.getByTestId('result-panel')).toBeHidden();
    await expect(page.getByTestId('game-status')).toHaveText('Your turn');
    await expect(page.locator('[data-testid^="ttt-"][data-enabled="true"]')).toHaveCount(9);
    await page.getByTestId('exit-game').click();
    await page.getByRole('link', { name: 'All games' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Games');
  });

  test('hidden-information games hide the board behind a hand-over screen between players', async ({
    page,
  }) => {
    await page.goto('/#/play/battleship');
    await page.getByRole('radio', { name: 'Two players on this device' }).click();
    await page.getByTestId('start-game').click();
    await expect(page.getByTestId('handover')).toContainText('Pass the device to Player 1');
    await expect(page.getByTestId('battleship-ready')).toHaveCount(0);
    await page.getByTestId('handover-ready').click();
    await page.getByTestId('battleship-ready').click();
    await expect(page.getByTestId('handover')).toContainText('Pass the device to Player 2');
    await expect(page.locator('[data-testid^="battleship-own"]')).toHaveCount(0);
    await page.getByTestId('handover-ready').click();
    await expect(page.getByTestId('battleship-ready')).toBeVisible();
  });

  test('a multi-player game offers 2–4 seats and hides resign (only 2-player games can resign)', async ({
    page,
  }) => {
    await page.goto('/#/play/ludo');
    await page.getByRole('radio', { name: '4 players' }).click();
    await page.getByTestId('start-game').click();
    await expect(page.getByTestId('player-strip').locator('li')).toHaveCount(4);
    await expect(page.getByTestId('resign')).toHaveCount(0);
    await page.getByTestId('ludo-roll').click();
    await expect(page.getByTestId('ludo-die')).toBeVisible();
  });

  test('remembers recently played games on the home screen', async ({ page }) => {
    await page.goto('/#/play/nim');
    await page.getByTestId('start-game').click();
    await page.goto('/#/');
    await expect(page.getByTestId('home-recent-list')).toContainText('Nim');
    await page.reload();
    await expect(page.getByTestId('home-recent-list')).toContainText('Nim');
  });
});

test.describe('catalog (Persian)', () => {
  test.use({ locale: 'fa-IR' });

  test('is right to left and searches Persian names', async ({ page }) => {
    await page.goto('/#/games');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('بازی‌ها');
    await page.getByTestId('catalog-search').fill('تخته نرد');
    await expect(cards(page)).toHaveCount(1);
    await expect(page.getByTestId('game-card-backgammon')).toContainText('تخته‌نرد');
    await expect(page.getByTestId('catalog-count')).toHaveText('۱ بازی پیدا شد');
  });
});

for (const viewport of [
  { width: 1100, height: 800 },
  { width: 800, height: 600 },
  { width: 390, height: 844 },
]) {
  test(`no horizontal overflow at ${viewport.width}×${viewport.height}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, locale: 'fa-IR' });
    const page = await context.newPage();
    for (const hash of ['#/', '#/games', '#/play/backgammon', '#/play/chess']) {
      await page.goto(`/${hash}`);
      if (hash.startsWith('#/play')) await page.getByTestId('start-game').click();
      await expect(page.locator('main')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, hash).toBeLessThanOrEqual(0);
    }
    await context.close();
  });
}

test('online play: two browsers create and join a room by code and play to a result (live server)', async ({
  browser,
}) => {
  test.skip(process.env['TEST_AUTH_E2E'] !== 'true', 'Needs the live server (TEST_AUTH_E2E=true).');
  test.setTimeout(90_000);
  const alice = await browser.newContext({ locale: 'en-US' });
  const bob = await browser.newContext({ locale: 'fa-IR' });
  const a = await alice.newPage();
  const b = await bob.newPage();
  for (const [page, name] of [
    [a, 'Alice'],
    [b, 'Bob'],
  ] as const) {
    await page.goto('/#/online/tic-tac-toe');
    await page.getByTestId('online-guest-name').fill(name);
    await page.getByTestId('online-guest').click();
    await expect(page.getByTestId('online-identity')).toContainText(name);
  }
  await expect(a.getByTestId('online-game')).toHaveValue('tic-tac-toe');
  await a.getByTestId('online-create').click();
  const code = (await a.getByTestId('online-room-code').textContent()) ?? '';
  expect(code).toMatch(/^[A-Z0-9]{4,16}$/);
  await expect(a.getByTestId('online-members')).toContainText('Alice');
  await b.getByTestId('online-code').fill(code.toLowerCase());
  await b.getByTestId('online-join').click();

  for (const page of [a, b]) await expect(page.getByTestId('online-connection')).toBeVisible();
  await expect(a.getByTestId('game-status')).toHaveText('Your turn');
  await expect(a.getByTestId('player-strip')).toContainText('Bob');
  // Alice takes the left column; Bob plays the middle column.
  const moves: [Page, string][] = [
    [a, 'ttt-0-0'],
    [b, 'ttt-0-1'],
    [a, 'ttt-1-0'],
    [b, 'ttt-1-1'],
    [a, 'ttt-2-0'],
  ];
  for (const [page, cell] of moves) {
    await expect(page.getByTestId(cell)).toHaveAttribute('data-enabled', 'true');
    await page.getByTestId(cell).click();
  }
  await expect(a.getByTestId('result-panel')).toContainText('You win!');
  await expect(a.getByTestId('result-panel')).toContainText('Result confirmed by the server.');
  await expect(b.getByTestId('result-panel')).toContainText('Alice');
  await alice.close();
  await bob.close();
});
