#!/usr/bin/env node
// Checks every Persian/English message pair in the workspace (PHASE_0_REPORT.md §7 A6):
//   - identical keys in fa and en;
//   - non-empty string values;
//   - identical ICU argument names in both languages;
//   - Persian typography: Persian ی/ک (no Arabic yeh/kaf) and zero-width non-joiners where required.
// Usage: node tools/i18n/check-parity.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const problems = [];

/** Message folders: the app resources plus every game's i18n folder. */
function localeFolders() {
  const folders = [join(root, 'packages', 'i18n', 'src', 'resources')];
  const games = join(root, 'games');
  if (existsSync(games)) {
    for (const game of readdirSync(games)) folders.push(join(games, game, 'src', 'i18n'));
  }
  return folders.filter(
    (folder) => existsSync(join(folder, 'en.json')) || existsSync(join(folder, 'fa.json')),
  );
}

const argumentNames = (message) =>
  [...message.matchAll(/\{\s*([A-Za-z0-9_]+)/g)].map((match) => match[1]).sort();

const persianRules = [
  [/[\u064A\u0643]/u, 'Arabic yeh or kaf instead of Persian ی or ک'],
  [
    /(?<![\u0600-\u06FF])(ن?می) (?=[\u0600-\u06FF])/u,
    'verb prefix می/نمی followed by a space instead of a ZWNJ',
  ],
  [/(?<=[\u0600-\u06FF]) (ها|های|هایی)(?![\u0600-\u06FF])/u, 'plural suffix written as a separate word'],
  [/\u200c\u200c|\u200c | \u200c/u, 'doubled ZWNJ or a ZWNJ next to a space'],
];

let pairs = 0;
let keys = 0;
for (const folder of localeFolders()) {
  const where = relative(root, folder);
  const load = (locale) => {
    const file = join(folder, `${locale}.json`);
    if (!existsSync(file)) {
      problems.push(`${where}: missing ${locale}.json`);
      return {};
    }
    return JSON.parse(readFileSync(file, 'utf8'));
  };
  const en = load('en');
  const fa = load('fa');
  pairs += 1;
  for (const key of new Set([...Object.keys(en), ...Object.keys(fa)])) {
    keys += 1;
    if (!(key in en)) problems.push(`${where}: "${key}" is missing in en.json`);
    if (!(key in fa)) problems.push(`${where}: "${key}" is missing in fa.json`);
    for (const [locale, value] of [
      ['en', en[key]],
      ['fa', fa[key]],
    ]) {
      if (value !== undefined && (typeof value !== 'string' || value.trim() === '')) {
        problems.push(`${where}: "${key}" in ${locale}.json must be a non-empty string`);
      }
    }
    if (typeof en[key] === 'string' && typeof fa[key] === 'string') {
      const a = argumentNames(en[key]).join(',');
      const b = argumentNames(fa[key]).join(',');
      if (a !== b) problems.push(`${where}: "${key}" has arguments {${a}} in en but {${b}} in fa`);
    }
    if (typeof fa[key] === 'string') {
      for (const [pattern, message] of persianRules) {
        if (pattern.test(fa[key])) problems.push(`${where}: "${key}" in fa.json: ${message}`);
      }
    }
  }
}

console.log(`Checked ${pairs} message pairs (${keys} keys).`);
if (problems.length > 0) {
  console.log(`\n${problems.length} problem(s):`);
  for (const problem of problems) console.log(`  - ${problem}`);
  process.exit(1);
}
console.log('No problems found.');
