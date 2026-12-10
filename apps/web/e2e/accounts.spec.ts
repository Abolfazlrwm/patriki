import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test.use({ locale: 'fa-IR', trace: 'off' });
test('account forms follow Persian and English direction without reversing email or recovery codes', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'حساب آنلاین' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByLabel('نشانی ایمیل')).toHaveAttribute('dir', 'ltr');
  await page.getByRole('button', { name: 'تعیین گذرواژهٔ جدید' }).click();
  await expect(page.getByLabel('کد بازیابی دریافتی از ایمیل')).toHaveAttribute('dir', 'ltr');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByLabel('Password')).toHaveAttribute('autocomplete', 'new-password');
});

test('registered player can sign in, renew after reload and sign out (live server)', async ({
  page,
  context,
}) => {
  test.skip(
    process.env['TEST_AUTH_E2E'] !== 'true',
    'Set TEST_AUTH_E2E=true, build server and migrate patriki_test first.',
  );
  const email = `${randomUUID()}@example.invalid`;
  const password = randomUUID();
  await page.goto('/#/account');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Display name').fill('آوا');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('status')).toContainText('Registration request processed');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('status')).toHaveText('You are signed in.');
  const cookie = (await context.cookies()).find((c) => c.name === '__Host-patriki-refresh');
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict' });
  expect(await page.evaluate(() => document.cookie)).not.toContain('patriki-refresh');
  await page.reload();
  await page.getByRole('button', { name: 'Renew session' }).click();
  await expect(page.getByRole('status')).toHaveText('You are signed in.');
  const renewed = (await context.cookies()).find((c) => c.name === '__Host-patriki-refresh');
  expect(renewed?.value).not.toBe(cookie?.value);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Signed out on this device.');
  await page.getByRole('button', { name: 'Renew session' }).click();
  await expect(page.getByRole('status')).toContainText('session has expired');
});

test('an empty 204 with a JSON header is a successful password reset', async ({ page }) => {
  // Protocol regression fixture; the live native test also traverses this response shape.
  await page.route('**/api/auth/password/reset', (route) =>
    route.fulfill({ status: 204, contentType: 'application/json' }),
  );
  await page.goto('/#/account');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Set a new password' }).click();
  await page.getByLabel('Recovery code from your email').fill('x'.repeat(43));
  await page.getByLabel('Password', { exact: true }).fill('A local regression fixture only');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('main [role=status]')).toContainText('Password changed');
});
