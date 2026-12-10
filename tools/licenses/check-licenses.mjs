#!/usr/bin/env node
// Dependency license policy (docs/LICENSE_AUDIT.md, Phase 1 work package A).
//
//   node tools/licenses/check-licenses.mjs            check every installed package
//   node tools/licenses/check-licenses.mjs --notices  also write THIRD_PARTY_NOTICES.txt
//   node tools/licenses/check-licenses.mjs --check-notices  fail when the notices file is stale
//
// Policy: production dependencies (everything the apps ship or run) must use a license from
// ALLOWED. Development-only tools may additionally use DEV_ONLY licenses. Anything else needs a
// reviewed entry in tools/licenses/exceptions.json (package, license, scope, reason, approver).
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = new Set(process.argv.slice(2));
const store = join(root, 'node_modules', '.pnpm');
const NOTICES_FILE = join(root, 'THIRD_PARTY_NOTICES.txt');

/** Permissive licenses compatible with distributing patriki under Apache-2.0. */
const ALLOWED = new Set([
  'MIT',
  'MIT-0',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'Unlicense',
  'CC0-1.0',
  'BlueOak-1.0.0',
  'Zlib',
  'OFL-1.1',
]);
/**
 * Acceptable only for build and test tools that are never shipped or run in production: weak,
 * file-level copyleft (MPL-2.0, EPL-2.0) and data licenses. Decision P1-30, pending owner review.
 * Found in Phase 1: lightningcss (MPL-2.0, Tailwind build), caniuse-lite (CC-BY-4.0) and
 * elkjs (EPL-2.0, Prisma Studio inside the prisma CLI).
 */
const DEV_ONLY = new Set(['MPL-2.0', 'EPL-2.0', 'CC-BY-4.0', 'CC-BY-3.0', 'Python-2.0']);

if (!existsSync(store)) {
  console.error('node_modules/.pnpm not found: run `pnpm install` first.');
  process.exit(2);
}

const exceptions = JSON.parse(readFileSync(join(root, 'tools', 'licenses', 'exceptions.json'), 'utf8'));

// ---------------------------------------------------------------------------------------------
// Inventory: every package in the pnpm store, keyed by its real directory.
// ---------------------------------------------------------------------------------------------

function readPackage(directory) {
  const file = join(directory, 'package.json');
  if (!existsSync(file)) return null;
  const json = JSON.parse(readFileSync(file, 'utf8'));
  return { directory, name: json.name, version: json.version, license: licenseOf(json), json };
}

function licenseOf(json) {
  if (typeof json.license === 'string') return json.license.trim();
  if (json.license && typeof json.license.type === 'string') return json.license.type;
  if (Array.isArray(json.licenses)) {
    const types = json.licenses
      .map((entry) => (typeof entry === 'string' ? entry : entry?.type))
      .filter(Boolean);
    if (types.length > 0) return types.length === 1 ? types[0] : `(${types.join(' OR ')})`;
  }
  return 'UNKNOWN';
}

function packagesIn(nodeModules) {
  const found = [];
  for (const entry of readdirSync(nodeModules)) {
    const path = join(nodeModules, entry);
    if (entry.startsWith('@')) {
      for (const scoped of readdirSync(path)) found.push(join(path, scoped));
    } else if (entry !== '.bin') {
      found.push(path);
    }
  }
  return found;
}

const inventory = new Map();
for (const entry of readdirSync(store)) {
  const nodeModules = join(store, entry, 'node_modules');
  if (!existsSync(nodeModules) || !lstatSync(join(store, entry)).isDirectory()) continue;
  for (const candidate of packagesIn(nodeModules)) {
    // The package itself is a real directory; its dependencies are symlinks next to it.
    if (lstatSync(candidate).isSymbolicLink()) continue;
    const info = readPackage(candidate);
    if (info) inventory.set(realpathSync(candidate), info);
  }
}

// ---------------------------------------------------------------------------------------------
// Production closure: runtime dependencies of every workspace package, followed transitively.
// ---------------------------------------------------------------------------------------------

const workspaceDirs = ['apps', 'packages', 'games'].flatMap((group) => {
  const base = join(root, group);
  return existsSync(base)
    ? readdirSync(base)
        .map((name) => join(base, name))
        .filter((dir) => existsSync(join(dir, 'package.json')))
    : [];
});
const workspaceReal = new Set(workspaceDirs.map((dir) => realpathSync(dir)));

function resolveFrom(packageDir, name, isWorkspace) {
  // Workspace packages resolve through their own node_modules; store packages through the
  // node_modules folder that contains them (pnpm places dependencies next to the package).
  const base = isWorkspace ? join(packageDir, 'node_modules') : containingNodeModules(packageDir);
  const candidate = join(base, name);
  return existsSync(candidate) ? realpathSync(candidate) : null;
}

function containingNodeModules(packageDir) {
  let current = dirname(packageDir);
  while (basename(current) !== 'node_modules' && current !== dirname(current)) current = dirname(current);
  return current;
}

const production = new Set();
const queue = workspaceDirs.map((dir) => ({ dir: realpathSync(dir), workspace: true }));
const visited = new Set();
while (queue.length > 0) {
  const { dir, workspace } = queue.shift();
  if (visited.has(dir)) continue;
  visited.add(dir);
  const json = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (!workspace) production.add(dir);
  const names = { ...(json.dependencies ?? {}), ...(json.optionalDependencies ?? {}) };
  for (const name of Object.keys(names)) {
    const resolved = resolveFrom(dir, name, workspace);
    if (!resolved) continue; // optional dependency for another platform
    queue.push({ dir: resolved, workspace: workspaceReal.has(resolved) });
  }
}

// ---------------------------------------------------------------------------------------------
// Policy evaluation
// ---------------------------------------------------------------------------------------------

/** Every way to satisfy an SPDX expression, as sets of license ids (OR of ANDs). */
function alternatives(expression) {
  const cleaned = expression.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned
    .split(/ OR /i)
    .map((option) => option.split(/ AND /i).map((id) => id.replace(/ WITH .*/i, '').trim()));
}

function verdict(license, isProduction) {
  const permitted = isProduction ? ALLOWED : new Set([...ALLOWED, ...DEV_ONLY]);
  return alternatives(license).some((ids) => ids.every((id) => permitted.has(id)));
}

function exceptionFor(info, isProduction) {
  return exceptions.find(
    (entry) =>
      entry.package === info.name &&
      entry.license === info.license &&
      (entry.scope === 'production' || !isProduction) &&
      (entry.versions === '*' || (Array.isArray(entry.versions) && entry.versions.includes(info.version))),
  );
}

const counts = new Map();
const violations = [];
const approved = [];
for (const [dir, info] of inventory) {
  const isProduction = production.has(dir);
  counts.set(info.license, (counts.get(info.license) ?? 0) + 1);
  if (verdict(info.license, isProduction)) continue;
  const exception = exceptionFor(info, isProduction);
  if (exception) approved.push({ info, isProduction, exception });
  else violations.push({ info, isProduction });
}

console.log(`Scanned ${inventory.size} installed packages (${production.size} in the production closure).`);
for (const [license, count] of [...counts].sort((a, b) => b[1] - a[1]))
  console.log(`  ${String(count).padStart(4)}  ${license}`);
for (const { info, isProduction, exception } of approved) {
  console.log(
    `Approved exception: ${info.name}@${info.version} (${info.license}, ${isProduction ? 'production' : 'development'}): ${exception.reason}`,
  );
}
if (violations.length > 0) {
  console.log(
    '\nLicense policy violations (add a reviewed entry to tools/licenses/exceptions.json only after approval):',
  );
  for (const { info, isProduction } of violations) {
    console.log(
      `  ${info.name}@${info.version}: ${info.license} (${isProduction ? 'production' : 'development only'}) - ${relative(root, info.directory)}`,
    );
  }
}

// ---------------------------------------------------------------------------------------------
// Third-party notices for the production closure
// ---------------------------------------------------------------------------------------------

function licenseText(directory) {
  // License files in either spelling, COPYING or NOTICE, with or without an extension.
  // cspell:disable-next-line
  const pattern = /^(licen[cs]e|copying|notice)(\.(md|txt|markdown))?$/i;
  const file = readdirSync(directory).find((name) => pattern.test(name));
  return file ? readFileSync(join(directory, file), 'utf8').replace(/\r\n/g, '\n').trim() : null;
}

function notices() {
  const entries = [...production]
    .map((dir) => inventory.get(dir) ?? readPackage(dir))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  const unique = entries.filter(
    (entry, index) =>
      index === 0 ||
      `${entry.name}@${entry.version}` !== `${entries[index - 1].name}@${entries[index - 1].version}`,
  );
  const parts = [
    'THIRD-PARTY SOFTWARE NOTICES',
    '',
    'patriki is licensed under the Apache License 2.0 (see LICENSE and NOTICE).',
    'It includes or depends on the following third-party packages, which keep their own licenses.',
    'Generated by tools/licenses/check-licenses.mjs --notices from the installed production dependencies.',
    '',
  ];
  for (const entry of unique) {
    parts.push('='.repeat(80), `${entry.name} ${entry.version}`, `License: ${entry.license}`);
    const homepage = typeof entry.json.homepage === 'string' ? entry.json.homepage : null;
    if (homepage) parts.push(`Homepage: ${homepage}`);
    parts.push(
      '',
      licenseText(entry.directory) ??
        '(The package does not ship a license file; see its license field above.)',
      '',
    );
  }
  return `${parts.join('\n').trimEnd()}\n`;
}

let failed = violations.length > 0;
if (args.has('--notices') || args.has('--check-notices')) {
  const content = notices();
  if (args.has('--check-notices')) {
    const current = existsSync(NOTICES_FILE) ? readFileSync(NOTICES_FILE, 'utf8') : '';
    if (current !== content) {
      console.log(
        '\nTHIRD_PARTY_NOTICES.txt is out of date: run node tools/licenses/check-licenses.mjs --notices',
      );
      failed = true;
    } else {
      console.log('\nTHIRD_PARTY_NOTICES.txt is up to date.');
    }
  } else {
    writeFileSync(NOTICES_FILE, content);
    console.log(`\nWrote ${relative(root, NOTICES_FILE)} (${production.size} production packages).`);
  }
}

console.log(failed ? '\nLicense check FAILED.' : '\nLicense check passed.');
process.exit(failed ? 1 : 0);
