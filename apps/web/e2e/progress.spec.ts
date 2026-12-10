import { expect, test } from '@playwright/test';

/** Favourites and local statistics are kept on the device and survive a reload. */
test.describe('favourites and local statistics', () => {
  test.use({ locale: 'en-US' });

  test('a favourite stays starred after a reload and appears on the home screen', async ({ page }) => {
    await page.goto('/#/games');
    await page.getByTestId('favorite-hex').click();
    await expect(page.getByTestId('favorite-hex')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('category-favorites').click();
    await expect(page.getByTestId('catalog-count')).toHaveText('1 game found');
    await page.reload();
    await expect(page.getByTestId('favorite-hex')).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/#/');
    await expect(page.getByTestId('home-favorites-list')).toContainText('Hex');
    // Shelves without any game are not offered.
    await page.goto('/#/games');
    await expect(page.getByTestId('category-sports')).toHaveCount(0);
  });

  test('a finished game against the computer is recorded once and can be cleared', async ({ page }) => {
    await page.goto('/#/play/tic-tac-toe');
    await page.getByText('Against the computer').click();
    await page.getByTestId('start-game').click();
    await page.getByTestId('resign').click();
    await expect(page.getByTestId('result-panel')).toBeVisible();
    await page.getByTestId('change-settings').click();
    await expect(page.getByTestId('game-record')).toContainText('1 game, 0 won, 1 lost, 0 drawn');
    await page.goto('/#/');
    await expect(page.getByTestId('home-results-list')).toContainText('Tic-Tac-Toe');
    await expect(page.getByTestId('home-results-list')).toContainText('Lost');
    await page.goto('/#/settings');
    await page.getByTestId('settings-clear-progress').click();
    await expect(page.getByTestId('settings-progress')).toContainText('0 finished games recorded');
    await page.goto('/#/');
    await expect(page.getByTestId('home-results-list')).toHaveCount(0);
  });
});
