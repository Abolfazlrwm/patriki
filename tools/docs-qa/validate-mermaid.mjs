#!/usr/bin/env node
// Parses every ```mermaid block in README*.md and docs/**/*.md with the real Mermaid parser.
//
// Usage: node tools/docs-qa/validate-mermaid.mjs <depsDir> [repoRoot]
//   depsDir must contain node_modules with mermaid and jsdom (run-all.mjs installs them).
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [depsDir, rootArg] = process.argv.slice(2);
if (!depsDir) {
  console.error('Usage: node validate-mermaid.mjs <depsDir> [repoRoot]');
  process.exit(2);
}
const root = resolve(rootArg ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
// Resolve packages from depsDir with ESM rules: a helper module placed there calls import.meta.resolve.
const resolverPath = join(resolve(depsDir), 'resolve-from-deps.mjs');
writeFileSync(resolverPath, 'export const resolveInDeps = (specifier) => import.meta.resolve(specifier);\n');
const { resolveInDeps } = await import(pathToFileURL(resolverPath).href);
const load = async (name) => import(resolveInDeps(name));

// Mermaid's parser expects a browser-like global environment.
const { JSDOM } = await load('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.DOMParser = dom.window.DOMParser;
globalThis.Element = dom.window.Element;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.SVGElement = dom.window.SVGElement;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });

const { default: mermaid } = await load('mermaid');
mermaid.initialize({ startOnLoad: false });

function markdownFiles(directory) {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return entry.startsWith('.') ? [] : markdownFiles(path);
    return entry.endsWith('.md') ? [path] : [];
  });
}

const files = [
  ...readdirSync(root)
    .filter((name) => /^README.*\.md$/.test(name))
    .map((name) => join(root, name)),
  ...markdownFiles(join(root, 'docs')),
];

let total = 0;
let failures = 0;
for (const file of files) {
  const blocks = [...readFileSync(file, 'utf8').matchAll(/```mermaid\r?\n([\s\S]*?)```/g)].map(
    (match) => match[1],
  );
  for (const [index, code] of blocks.entries()) {
    total += 1;
    try {
      const result = await mermaid.parse(code);
      console.log(`OK    ${relative(root, file)} #${index + 1} (${result?.diagramType ?? 'parsed'})`);
    } catch (error) {
      failures += 1;
      const message = String(error?.message ?? error)
        .split('\n')
        .slice(0, 4)
        .join(' | ');
      console.log(`FAIL  ${relative(root, file)} #${index + 1}: ${message}`);
    }
  }
}
console.log(`\n${total} diagrams, ${failures} failures`);
process.exit(failures ? 1 : 0);
