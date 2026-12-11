#!/usr/bin/env node
// Runs every documentation check used in the Phase 0 review and prints a summary.
//
// Usage: node tools/docs-qa/run-all.mjs [--external]
//   --external  also check every external link (needs network access)
//
// The first run installs pinned tool versions into .cache/docs-qa (git-ignored), which needs
// network access once. Requires Node.js 24.15 or later (the project baseline; jsdom and cspell
// need Node 22.18+ / 24.15+).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOLS = {
  'markdownlint-cli2': '0.24.2',
  cspell: '10.7.0',
  mermaid: '11.17.2',
  jsdom: '31.0.1',
  typescript: '6.0.3',
  '@standard-schema/spec': '1.1.0',
  '@types/react': '19.3.3',
};

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const deps = join(root, '.cache', 'docs-qa');
const external = process.argv.includes('--external');

function installTools() {
  const manifest = join(deps, 'package.json');
  const wanted = JSON.stringify(TOOLS);
  const installed =
    existsSync(manifest) && JSON.parse(readFileSync(manifest, 'utf8')).patrikiTools === wanted;
  if (installed && existsSync(join(deps, 'node_modules'))) return;
  mkdirSync(deps, { recursive: true });
  writeFileSync(
    manifest,
    JSON.stringify({ private: true, patrikiTools: wanted, dependencies: TOOLS }, null, 2),
  );
  console.log(`Installing pinned documentation tools into ${deps} ...`);
  const result = spawnSync('npm install --no-audit --no-fund --ignore-scripts', {
    cwd: deps,
    stdio: 'inherit',
    shell: true,
  });
  if (result.status !== 0) throw new Error('npm install failed');
}

function binOf(packageName, binName = packageName) {
  // Read package.json from disk: some packages do not export "./package.json".
  const packageDir = join(deps, 'node_modules', ...packageName.split('/'));
  const { bin } = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
  const relativeBin = typeof bin === 'string' ? bin : bin[binName];
  return join(packageDir, relativeBin);
}

function check(name, args) {
  console.log(`\n=== ${name}`);
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  return { name, ok: result.status === 0 };
}

installTools();

const results = [
  check('Links, anchors, identifiers, Persian text' + (external ? ', external links' : ''), [
    join(here, 'check-docs.mjs'),
    ...(external ? ['--external'] : []),
  ]),
  check('Markdown structure (markdownlint-cli2)', [
    binOf('markdownlint-cli2'),
    '--config',
    'tools/docs-qa/markdownlint.jsonc',
    'README.md',
    'README.fa.md',
    'CONTRIBUTING.md',
    'docs/*.md',
    'docs/adr/*.md',
    'docs/phase-1/*.md',
    'docs/release/*.md',
    'docs/mvp/*.md',
    'docs/releases/*.md',
    'docs/deployment/*.md',
    'docs/spikes/*.md',
    'docs/presentation/README.md',
    'docs/presentation/assets/fonts/README.md',
    'tools/**/*.md',
  ]),
  check('Spelling, US English (cspell)', [
    binOf('cspell'),
    '--config',
    'tools/docs-qa/cspell.json',
    '--no-progress',
    'README.md',
    'CONTRIBUTING.md',
    'docs/**/*.md',
    'tools/**/*.md',
    'tools/**/*.mjs',
  ]),
  check('Mermaid diagrams parse', [join(here, 'validate-mermaid.mjs'), deps, root]),
  check('Game SDK proposals type-check', [join(here, 'check-sdk-types.mjs'), deps, root]),
];

console.log('\n=== Summary');
for (const { name, ok } of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
