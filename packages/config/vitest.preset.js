// Shared Vitest settings: resolve workspace packages from their TypeScript sources
// (the "source" export condition), so tests never depend on a previous build.
/** @type {import('vitest/config').ViteUserConfig} */
export const sharedVitestConfig = {
  resolve: { conditions: ['source'] },
  ssr: { resolve: { conditions: ['source'] } },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'test/**/*.test.ts'],
    restoreMocks: true,
    passWithNoTests: false,
    // Turbo runs every package's tests in parallel and CI runners are slower than a desktop; heavy
    // tests (AI searches, random playouts) must still bound their own work with budgets.
    testTimeout: 15_000,
  },
};

/**
 * Game packages run the conformance kit, which replays the full action log after every ply of
 * several random playouts (deliberately exhaustive and quadratic). Under Turbo's parallel load a
 * long playout (chess, Ludo, backgammon) can need more than the general limit.
 */
/** @type {import('vitest/config').ViteUserConfig} */
export const gameVitestConfig = {
  ...sharedVitestConfig,
  test: { ...sharedVitestConfig.test, testTimeout: 60_000 },
};
