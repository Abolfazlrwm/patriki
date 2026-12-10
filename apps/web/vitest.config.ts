import { defineConfig } from 'vitest/config';
import { sharedVitestConfig } from '@patriki/config/vitest';

export default defineConfig({
  ...sharedVitestConfig,
  test: { ...sharedVitestConfig.test, include: ['src/**/*.test.ts'] },
});
