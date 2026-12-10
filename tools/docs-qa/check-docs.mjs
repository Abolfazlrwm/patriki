#!/usr/bin/env node
// patriki documentation quality check (dependency-free; Node.js >= 20).
//
// Checks every Markdown file in README*.md, docs/** and tools/**:
//   1. relative links point to existing files and existing heading anchors (GitHub slug rules);
//   2. every referenced identifier (D-, Q-, SP-, TR-, security S-, source S-, X-) is defined;
//   3. Persian text uses Persian code points (U+06CC yeh, U+06A9 kaf; lines pairing both forms are examples)
//      and zero-width non-joiners where Persian typesetting requires them;
//   4. optional (--external): every external link answers (needs network access).
//
// Usage: node tools/docs-qa/check-docs.mjs [repoRoot] [--external]
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const cliArgs = process.argv.slice(2);
const checkExternal = cliArgs.includes('--external');
const rootArg = cliArgs.find((arg) => !arg.startsWith('--'));
const root = resolve(rootArg ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
const problems = [];

function listMarkdown(directory) {
  const found = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      if (entry !== 'node_modules' && !entry.startsWith('.')) found.push(...listMarkdown(path));
    } else if (entry.endsWith('.md')) {
      found.push(path);
    }
  }
  return found;
}

const files = [
  ...readdirSync(root)
    .filter((name) => /^README.*\.md$/.test(name))
    .map((name) => join(root, name)),
  ...['docs', 'tools'].flatMap((dir) => (existsSync(join(root, dir)) ? listMarkdown(join(root, dir)) : [])),
];

const stripCode = (text) => text.replace(/```[\s\S]*?```/g, '');

function slugify(heading) {
  return heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // links -> text
    .replace(/<(https?:\/\/[^>]+)>/g, '$1') // autolinks -> URL text
    .replace(/[`*]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
    .replace(/ /g, '-');
}

function anchorsOf(file) {
  const seen = new Map();
  const anchors = new Set();
  for (const line of stripCode(readFileSync(file, 'utf8')).split(/\r?\n/)) {
    const match = /^(#{1,6})\s+(.*)$/.exec(line);
    if (!match) continue;
    const base = slugify(match[2]);
    const count = seen.get(base) ?? 0;
    anchors.add(count ? `${base}-${count}` : base);
    seen.set(base, count + 1);
  }
  return anchors;
}

const anchorCache = new Map();
const anchorsFor = (file) => {
  if (!anchorCache.has(file)) anchorCache.set(file, anchorsOf(file));
  return anchorCache.get(file);
};

// 1. Links and anchors
let linkCount = 0;
for (const file of files) {
  const text = stripCode(readFileSync(file, 'utf8'));
  for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = match[1];
    if (/^(https?:|mailto:)/.test(target)) continue;
    linkCount += 1;
    const [filePart, anchor] = target.split('#');
    const targetFile = filePart ? resolve(dirname(file), decodeURI(filePart)) : file;
    if (!existsSync(targetFile)) {
      problems.push(`${relative(root, file)}: missing file -> ${target}`);
      continue;
    }
    if (anchor && targetFile.endsWith('.md') && !anchorsFor(targetFile).has(anchor)) {
      problems.push(`${relative(root, file)}: missing anchor -> ${target}`);
    }
  }
}

// 2. Identifier consistency
const read = (path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : '');
const definitions = {
  decision: {
    pattern: /\bD-\d{2}\b/g,
    defined: new Set(
      read('docs/TECH_STACK_DECISIONS.md')
        .match(/^\| (D-\d{2}) \|/gm)
        ?.map((s) => s.slice(2, 6)),
    ),
  },
  question: {
    pattern: /\bQ-\d{2}\b/g,
    defined: new Set(
      read('docs/PHASE_0_REPORT.md')
        .match(/^\| (Q-\d{2}) \|/gm)
        ?.map((s) => s.slice(2, 6)),
    ),
  },
  spike: {
    pattern: /\bSP-\d{2}\b/g,
    defined: new Set(
      read('docs/DEVELOPMENT_ROADMAP.md')
        .match(/^\| (SP-\d{2}) \|/gm)
        ?.map((s) => s.slice(2, 7)),
    ),
  },
  techRisk: {
    pattern: /\bTR-\d{2}\b/g,
    defined: new Set(
      read('docs/TECH_STACK_DECISIONS.md')
        .match(/^\| (TR-\d{2}) \|/gm)
        ?.map((s) => s.slice(2, 7)),
    ),
  },
  securityRisk: {
    pattern: /\bS-[CHML]\d{1,2}\b/g,
    defined: new Set(
      read('docs/SECURITY.md')
        .match(/^\| (S-[CHML]\d{1,2}) \|/gm)
        ?.map((s) => s.slice(2).replace(/ \|$/, '')),
    ),
  },
  source: {
    pattern: /\bS-\d{2}\b/g,
    defined: new Set(
      read('docs/SOURCES.md')
        .match(/^\| (S-\d{2}) \|/gm)
        ?.map((s) => s.slice(2, 6)),
    ),
  },
  secondary: {
    pattern: /\bX-\d{2}\b/g,
    defined: new Set(
      read('docs/SOURCES.md')
        .match(/^\| (X-\d{2}) \|/gm)
        ?.map((s) => s.slice(2, 6)),
    ),
  },
};
const counts = {};
for (const [kind, { pattern, defined }] of Object.entries(definitions)) {
  counts[kind] = defined.size;
  for (const file of files) {
    for (const id of readFileSync(file, 'utf8').match(pattern) ?? []) {
      if (!defined.has(id)) problems.push(`${relative(root, file)}: undefined ${kind} identifier ${id}`);
    }
  }
}

// 3. Persian text
//    a. code points: Arabic yeh U+064A / kaf U+0643 are only allowed in normalization examples;
//    b. zero-width non-joiner (ZWNJ, U+200C) where Persian typesetting requires it.
const persianTypography = [
  [
    /(?<![\u0600-\u06FF])(ن?می) (?=[\u0600-\u06FF])/u,
    'verb prefix می/نمی followed by a space instead of a ZWNJ',
  ],
  [
    /(?<=[\u0600-\u06FF]) (ها|های|هایی)(?![\u0600-\u06FF])/u,
    'plural suffix written as a separate word instead of after a ZWNJ',
  ],
  [
    /(?<=[\u0600-\u06FF]) (تر|ترین)(?![\u0600-\u06FF])/u,
    'comparative suffix written as a separate word instead of after a ZWNJ',
  ],
  [/\u200c\u200c|\u200c | \u200c/u, 'doubled ZWNJ or a ZWNJ next to a space'],
];
for (const file of files) {
  readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .forEach((line, index) => {
      const where = `${relative(root, file)}:${index + 1}`;
      const strayYeh = line.includes('\u064A') && !line.includes('\u06CC');
      const strayKaf = line.includes('\u0643') && !line.includes('\u06A9');
      // Lines that show the Persian and Arabic forms together are normalization examples, not errors.
      if (strayYeh || strayKaf) problems.push(`${where}: Arabic yeh/kaf code point in Persian text`);
      for (const [pattern, message] of persianTypography) {
        if (pattern.test(line)) problems.push(`${where}: ${message}`);
      }
    });
}

// 4. External links (optional, network). 401/403/429 mean the site refused automated access:
//    reported for a manual browser check, not counted as broken.
async function externalLinkReport() {
  const urls = new Map();
  for (const file of files) {
    const text = stripCode(readFileSync(file, 'utf8')).replace(/`[^`\n]*`/g, '');
    for (const match of text.matchAll(/https?:\/\/[^\s)<>\]"'`|]+/g)) {
      const url = match[0].replace(/[.,;:*]+$/, '');
      if (!urls.has(url)) urls.set(url, relative(root, file));
    }
  }
  async function probe(url) {
    let last = 'no response';
    for (const method of ['HEAD', 'GET']) {
      try {
        const response = await fetch(url, {
          method,
          redirect: 'follow',
          signal: AbortSignal.timeout(20000),
          headers: { 'user-agent': 'Mozilla/5.0 (compatible; patriki-docs-link-check)' },
        });
        if (response.ok) return { url, status: response.status };
        last = response.status;
      } catch (error) {
        last = `error ${error.cause?.code ?? error.name}`;
      }
    }
    return { url, status: last };
  }
  const queue = [...urls.keys()];
  const results = [];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (queue.length) results.push(await probe(queue.shift()));
    }),
  );
  const blocked = results.filter((r) => [401, 403, 429].includes(r.status));
  const broken = results.filter(
    (r) => typeof r.status !== 'number' || (r.status >= 400 && !blocked.includes(r)),
  );
  console.log(
    `External links: ${results.length} checked, ${results.length - blocked.length - broken.length} OK, ${blocked.length} refused automated access, ${broken.length} broken.`,
  );
  for (const r of blocked)
    console.log(`  ? ${r.status} ${r.url} (open in a browser to confirm; first used in ${urls.get(r.url)})`);
  for (const r of broken) problems.push(`${urls.get(r.url)}: external link ${r.url} -> ${r.status}`);
}

if (checkExternal) await externalLinkReport();

const unique = [...new Set(problems)];
console.log(`Checked ${files.length} Markdown files and ${linkCount} relative links.`);
console.log(
  `Defined identifiers: ${Object.entries(counts)
    .map(([kind, n]) => `${kind}=${n}`)
    .join(', ')}`,
);
if (unique.length) {
  console.log(`\n${unique.length} problem(s):`);
  for (const problem of unique) console.log(`  - ${problem}`);
  process.exit(1);
}
console.log('No problems found.');
