#!/usr/bin/env node
// Checks that every version declaration in the workspace agrees with the root package.json.
//
//   node tools/release/check-version.mjs            all declarations agree
//   node tools/release/check-version.mjs v0.3.1     ... and agree with this release tag
//
// Covered: every workspace package.json, the Tauri configuration, Cargo.toml, the
// patriki-desktop entry of Cargo.lock and the Android versionName/versionCode
// (versionCode = major * 10000 + minor * 100 + patch). Exit code 1 lists every mismatch.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const expected = JSON.parse(read('package.json')).version;
const problems = [];
const expect = (where, actual, wanted = expected) => {
  if (actual !== wanted) problems.push(`${where}: found ${actual ?? 'nothing'}, expected ${wanted}`);
};

if (!/^\d+\.\d+\.\d+$/.test(expected)) problems.push(`package.json: ${expected} is not MAJOR.MINOR.PATCH`);

const tag = process.argv[2];
if (tag !== undefined) expect(`release tag ${tag}`, tag, `v${expected}`);

const manifests = execFileSync('git', ['ls-files', '*package.json'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter((path) => path.endsWith('package.json'));
for (const path of manifests) expect(path, JSON.parse(read(path)).version);

expect('apps/desktop/src-tauri/tauri.conf.json', JSON.parse(read('apps/desktop/src-tauri/tauri.conf.json')).version);
expect(
  'apps/desktop/src-tauri/Cargo.toml',
  /^\[package\][^[]*?^version = "([^"]+)"/m.exec(read('apps/desktop/src-tauri/Cargo.toml'))?.[1],
);
expect(
  'apps/desktop/src-tauri/Cargo.lock (patriki-desktop)',
  /name = "patriki-desktop"\r?\nversion = "([^"]+)"/.exec(read('apps/desktop/src-tauri/Cargo.lock'))?.[1],
);

const gradle = read('apps/mobile/android/app/build.gradle');
expect('apps/mobile/android/app/build.gradle versionName', /versionName "([^"]+)"/.exec(gradle)?.[1]);
const [major, minor, patch] = expected.split('.').map(Number);
expect(
  'apps/mobile/android/app/build.gradle versionCode',
  /versionCode (\d+)/.exec(gradle)?.[1],
  String(major * 10000 + minor * 100 + patch),
);

if (problems.length > 0) {
  console.error(`Version declarations disagree with ${expected}:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(
  `All ${manifests.length + 5} version declarations are ${expected}${tag ? ` and match ${tag}` : ''}.`,
);
