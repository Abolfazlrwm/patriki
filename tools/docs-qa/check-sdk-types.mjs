#!/usr/bin/env node
// Type-checks the TypeScript interface proposals in docs/GAME_SDK.md.
// All ```ts blocks are concatenated into one module and compiled with `tsc --noEmit` in strict mode.
//
// Usage: node tools/docs-qa/check-sdk-types.mjs <depsDir> [repoRoot]
//   depsDir must contain node_modules with typescript, @standard-schema/spec and @types/react (run-all.mjs installs them).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [depsDirArg, rootArg] = process.argv.slice(2);
if (!depsDirArg) {
  console.error('Usage: node check-sdk-types.mjs <depsDir> [repoRoot]');
  process.exit(2);
}
const depsDir = resolve(depsDirArg);
const root = resolve(rootArg ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
const typescriptDir = join(depsDir, 'node_modules', 'typescript');
const tscPath = join(
  typescriptDir,
  JSON.parse(readFileSync(join(typescriptDir, 'package.json'), 'utf8')).bin.tsc,
);

const blocks = [
  ...readFileSync(join(root, 'docs', 'GAME_SDK.md'), 'utf8').matchAll(/```ts\r?\n([\s\S]*?)```/g),
].map((match) => match[1]);
// The work folder sits inside depsDir so `import('@standard-schema/spec')` resolves from its node_modules.
const work = join(depsDir, 'sdk-check');
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
writeFileSync(join(work, 'proposal.ts'), blocks.join('\n'));
writeFileSync(
  join(work, 'tsconfig.json'),
  JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2023',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        lib: ['ES2023', 'DOM'],
        strict: true,
        noUncheckedIndexedAccess: true,
        exactOptionalPropertyTypes: true,
        noEmit: true,
        skipLibCheck: true,
        types: [],
      },
      files: ['proposal.ts'],
    },
    null,
    2,
  ),
);

const result = spawnSync(
  process.execPath,
  [tscPath, '-p', join(work, 'tsconfig.json'), '--pretty', 'false'],
  {
    encoding: 'utf8',
  },
);
const version = spawnSync(process.execPath, [tscPath, '--version'], { encoding: 'utf8' }).stdout.trim();
const diagnostics = (result.stdout + result.stderr).trim();
console.log(`${blocks.length} TypeScript blocks from docs/GAME_SDK.md, ${version}, strict mode`);
console.log(diagnostics ? diagnostics : '0 diagnostics');
process.exit(result.status === 0 ? 0 : 1);
