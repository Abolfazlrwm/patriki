import { sharedVitestConfig } from '@patriki/config/vitest';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  ...sharedVitestConfig,
  // NestJS needs legacy decorators and design-time type metadata (parameter injection).
  oxc: { decorator: { legacy: true, emitDecoratorMetadata: true } },
  test: {
    ...sharedVitestConfig.test,
    globalSetup: ['test/global-setup.ts'],
    // Integration suites share one test database and Redis database, so files run one at a time.
    fileParallelism: false,
    hookTimeout: 60_000,
  },
});
