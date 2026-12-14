import { expect, test } from '@playwright/test';

// Browser-only UI contract. No phone, permission manager, JNI, peer, or camera is simulated as a pass.
// No real room or credential is created and this bridge is never shipped with the application.
test.use({ trace: 'off', locale: 'en-US', viewport: { width: 390, height: 844 } });

test('Android bridge simulation: explain first, recover from denial, clear stale interfaces and keep QR alternatives', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let attempts = 0;
    Object.assign(window, {
      androidBridge: {},
      Capacitor: {
        isNativePlatform: () => true,
        PluginHeaders: [
          {
            name: 'App',
            methods: [
              { name: 'getInfo', rtype: 'promise' },
              { name: 'addListener', rtype: 'callback' },
              { name: 'removeListener', rtype: 'promise' },
            ],
          },
          { name: 'PatrikiLan', methods: [{ name: 'request', rtype: 'promise' }] },
        ],
        nativeCallback: () => 'ui-only',
        nativePromise: (plugin: string, method: string, options?: { command?: { op?: string } }) => {
          if (plugin === 'App' && method === 'getInfo') return Promise.resolve({ version: '0.7.1' });
          if (plugin === 'App' && method === 'removeListener') return Promise.resolve();
          if (plugin !== 'PatrikiLan' || options?.command?.op !== 'interfaces') {
            document.documentElement.dataset['unexpectedOperation'] = 'true';
            return Promise.reject(new Error('Unexpected test operation'));
          }
          attempts++;
          document.documentElement.dataset['interfaceChecks'] = String(attempts);
          if (attempts !== 2) return Promise.reject(new Error('lan.permission'));
          return Promise.resolve({ value: [{ name: 'UI fixture', address: '192.168.42.8' }] });
        },
      },
    });
  });
  await page.goto('/#/lan');
  const root = page.locator('html');
  const network = page.getByTestId('local-network');
  const join = network.getByRole('button', { name: 'Join by IP and pairing code' });
  const camera = network.getByLabel('Take a photo of the invitation QR');
  const album = network.getByLabel('Choose a saved QR image');
  const check = network.getByRole('button', { name: 'Check local network' });
  await expect(check).toHaveAccessibleDescription(/Android 17/);
  await expect(join).toBeDisabled();
  await expect(camera).toBeDisabled();
  await expect(root).not.toHaveAttribute('data-interface-checks');
  await check.press('Enter');
  await expect(network.getByRole('alert')).toContainText('In Android Settings');
  await expect(root).toHaveAttribute('data-interface-checks', '1');
  await expect(join).toBeDisabled();
  await network.getByRole('button', { name: 'Refresh interfaces' }).click();
  await expect(join).toBeEnabled();
  await expect(camera).toHaveAttribute('capture', 'environment');
  await expect(album).not.toHaveAttribute('capture');
  await expect(album).toHaveAccessibleDescription(/Keep the QR private/);
  await network.getByLabel('Player name').fill('Guest');
  await album.setInputFiles({
    name: 'unreadable.png',
    mimeType: 'image/png',
    buffer: Buffer.from('invalid image'),
  });
  await expect(network.getByRole('alert')).toContainText('not a Patriki LAN invitation');
  await expect(album).toHaveValue('');
  await expect(join).toBeEnabled();
  await page.getByRole('button', { name: 'فارسی', exact: true }).click();
  await expect(root).toHaveAttribute('dir', 'rtl');
  await expect(network.getByLabel('انتخاب تصویر ذخیره‌شدهٔ QR')).toBeEnabled();
  await network.getByRole('button', { name: 'بازخوانی رابط‌های شبکه' }).click();
  await expect(network.getByRole('alert')).toContainText('مجوزها');
  await expect(network.getByRole('button', { name: 'ساخت اتاق شبکهٔ محلی' })).toBeDisabled();
  await expect(network.getByLabel('انتخاب تصویر ذخیره‌شدهٔ QR')).toBeDisabled();
  await expect(network.getByRole('combobox', { name: /رابط وای/ }).locator('option')).toHaveCount(0);
  await expect(root).toHaveAttribute('data-interface-checks', '3');
  await expect(root).not.toHaveAttribute('data-unexpected-operation');
});
