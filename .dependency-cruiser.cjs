// Dependency boundaries from docs/ARCHITECTURE.md §7.3 and §8.1, with the Phase 1 decisions in
// docs/phase-1/DECISION_LOG.md (P1-10: the server may use only the authority entry of @patriki/net).
// Run with: pnpm run deps:check
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies make packages impossible to reason about and to split.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-unresolvable',
      severity: 'error',
      comment: 'Every import must resolve (catches typos and missing dependencies).',
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: 'leaf-packages-stay-leaves',
      severity: 'error',
      comment: '§8.1 rule 1: game-sdk, protocol, i18n and ui import no other workspace package.',
      from: { path: '^packages/(game-sdk|protocol|i18n|ui)/src/' },
      to: { path: '^(packages|games|apps)/', pathNot: '^packages/$1/' },
    },
    {
      name: 'engines-are-pure',
      severity: 'error',
      comment: '§8.1 rule 2: a game engine imports only its own engine files and the Game SDK.',
      from: { path: '^games/([^/]+)/src/engine/' },
      to: { pathNot: ['^games/$1/src/engine/', '^packages/game-sdk/src/'] },
    },
    {
      name: 'games-are-self-contained',
      severity: 'error',
      comment: '§8.1 rule 3: games never import apps, net, platform, protocol or another game.',
      from: { path: '^games/([^/]+)/src/' },
      to: { path: '^(apps/|packages/(net|platform|protocol)/|games/)', pathNot: '^games/$1/' },
    },
    {
      name: 'game-logic-without-react',
      severity: 'error',
      comment: 'Only the renderer entry of a game may use React or UI code; rules and AI stay UI-free.',
      from: { path: '^games/[^/]+/src/', pathNot: '^games/[^/]+/src/renderer/' },
      to: { path: '(^packages/ui/|node_modules/(react|react-dom)/|^games/[^/]+/src/renderer/)' },
    },
    {
      name: 'net-is-platform-free',
      severity: 'error',
      comment: '§8.1 rule 4: net defines driver interfaces; it never imports platform, UI, apps or games.',
      from: { path: '^packages/net/src/' },
      to: { path: '^(packages/(platform|ui|i18n)/|apps/|games/)' },
    },
    {
      name: 'platform-boundaries',
      severity: 'error',
      comment: 'platform implements net driver interfaces only; it never imports UI, apps or games.',
      from: { path: '^packages/platform/src/' },
      to: { path: '^(packages/(ui|i18n|game-sdk|protocol)/|apps/|games/)' },
    },
    {
      name: 'server-uses-only-the-authority-core',
      severity: 'error',
      comment:
        'P1-10: apps/server may import @patriki/net/authority, never the client, LAN or platform code.',
      from: { path: '^apps/server/src/' },
      to: { path: '^packages/net/src/', pathNot: '^packages/net/src/(authority/|rate-limit\\.ts$)' },
    },
    {
      name: 'server-without-ui',
      severity: 'error',
      comment: '§7.3 and §8.1 rule 5: the server never imports UI, platform code, renderers or other apps.',
      from: { path: '^apps/server/src/' },
      to: { path: '^(packages/(ui|platform)/|games/[^/]+/src/renderer/|apps/(?!server/))' },
    },
    {
      name: 'web-reaches-games-through-the-registry',
      severity: 'error',
      comment:
        'GAME_SDK §13: only the generated registries import game packages, so adding a game needs no app change.',
      from: {
        path: '^apps/web/src/',
        pathNot: '^apps/web/src/(games/registry|ai/ai-registry)\\.generated\\.ts$',
      },
      to: { path: '^games/' },
    },
    {
      name: 'apps-are-independent',
      severity: 'error',
      comment: 'Apps never import each other; shells consume the web build artifact only.',
      from: { path: '^apps/([^/]+)/' },
      to: { path: '^apps/', pathNot: '^apps/$1/' },
    },
    {
      name: 'packages-never-import-apps',
      severity: 'error',
      comment: 'Libraries must not depend on the applications that use them.',
      from: { path: '^(packages|games)/' },
      to: { path: '^apps/' },
    },
    {
      name: 'no-dev-dependencies-in-production-code',
      severity: 'error',
      comment: 'Runtime code must not need a devDependency (type-only imports are fine).',
      from: {
        path: '^(apps|packages|games)/[^/]+/src/',
        pathNot: '(\\.test\\.tsx?$|/test/|/e2e/)',
      },
      to: { dependencyTypes: ['npm-dev'], dependencyTypesNot: ['type-only'] },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: {
      path: [
        '(^|/)node_modules/',
        '(^|/)dist/',
        '(^|/)frontend-dist/',
        '(^|/)test-results/',
        '(^|/)playwright-report/',
        '^apps/server/src/generated/',
        '^apps/desktop/src-tauri/',
        '^apps/mobile/android/',
        '\\.d\\.ts$',
      ],
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.depcruise.json' },
    enhancedResolveOptions: {
      // Workspace packages are resolved to their TypeScript sources (decision P1-09).
      conditionNames: ['source', 'import', 'types', 'default'],
      exportsFields: ['exports'],
      mainFields: ['module', 'main', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json'],
    },
    reporterOptions: {
      text: { highlightFocused: true },
    },
  },
};
