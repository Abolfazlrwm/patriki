// @ts-check
// Workspace-wide ESLint flat config (ARCHITECTURE.md §8.1, PHASE_0_REPORT.md §7 A3).
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Game engines must be deterministic and platform-free (ARCHITECTURE.md §8.1 rule 2). */
const engineDeterminism = {
  'no-restricted-globals': [
    'error',
    ...[
      'window',
      'document',
      'navigator',
      'localStorage',
      'sessionStorage',
      'setTimeout',
      'setInterval',
      'setImmediate',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'crypto',
      'performance',
      'process',
    ].map((name) => ({
      name,
      message: 'Game engines are pure: no platform, timer, I/O or entropy globals.',
    })),
  ],
  'no-restricted-syntax': [
    'error',
    {
      selector: "MemberExpression[object.name='Math'][property.name='random']",
      message: 'Use the SDK ChaCha20 RNG stored in the game state.',
    },
    {
      selector: "MemberExpression[object.name='Date']",
      message: 'Engines receive time through RuleContext.now.',
    },
    {
      selector: "NewExpression[callee.name='Date']",
      message: 'Engines receive time through RuleContext.now.',
    },
    {
      selector: "MemberExpression[object.name='Intl']",
      message: 'Locale formatting belongs to the renderer, not the engine.',
    },
    {
      selector: 'CallExpression[callee.property.name=/^toLocale/]',
      message: 'Locale formatting belongs to the renderer, not the engine.',
    },
  ],
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        {
          regex: '^(?!@patriki/game-sdk(/|$)|\\.{1,2}/)',
          message: 'Engines may import only @patriki/game-sdk and their own files.',
        },
      ],
    },
  ],
};

/** Layout must use logical directions so Persian (RTL) works (UI_GUIDELINES.md §7). */
const physicalClass =
  '(^|\\s)(-?m[lr]|p[lr]|left|right|border-[lr]|rounded-[lr]|rounded-[tb][lr]|text-(left|right)|float-(left|right)|scroll-[mp][lr])(-|\\s|$)';
const logicalCss = {
  'no-restricted-syntax': [
    'error',
    {
      selector: `JSXAttribute[name.name='className'] Literal[value=/${physicalClass}/]`,
      message:
        'Use logical utilities (ms-/me-/ps-/pe-/start-/end-/text-start/text-end) instead of left/right.',
    },
    {
      selector: `JSXAttribute[name.name='className'] TemplateElement[value.raw=/${physicalClass}/]`,
      message:
        'Use logical utilities (ms-/me-/ps-/pe-/start-/end-/text-start/text-end) instead of left/right.',
    },
    {
      selector:
        "JSXAttribute[name.name='style'] Property[key.name=/^(marginLeft|marginRight|paddingLeft|paddingRight|left|right|borderLeft|borderRight)$/]",
      message: 'Use logical CSS properties (marginInlineStart, insetInlineEnd, …).',
    },
  ],
};

export default defineConfig(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/.turbo/**',
      '**/*.d.ts',
      '.research/**',
      '**/.cache/**',
      'docs/**',
      'apps/desktop/src-tauri/**',
      'apps/desktop/frontend-dist/**',
      'release/**',
      'apps/mobile/android/**',
      'apps/server/src/generated/**',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-console': 'off' },
  },
  {
    files: ['**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules, ...logicalCss },
  },
  {
    files: ['games/*/src/engine/**/*.ts'],
    rules: engineDeterminism,
  },
  {
    files: ['**/*.test.ts', '**/*.test.tsx', '**/test/**/*.ts', 'apps/web/e2e/**/*.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
);
