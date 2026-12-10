#!/usr/bin/env node
// Builds the Phase 0 presentation decks: Markdown -> HTML (Marp CLI) -> PDF (headless Chromium print).
//
// Usage:
//   node tools/presentation/build-decks.mjs [--only en|fa] [--no-pdf]
//
// Environment:
//   MARP_CLI     Path to a local Marp CLI executable. Default: npx @marp-team/marp-cli@4.5.1
//   CHROME_PATH  Path to Microsoft Edge, Google Chrome or Chromium. Default: common install paths.
//
// Why the PDF step does not use `marp --pdf`: with Edge 158 the Marp CLI PDF export failed
// ("Protocol error (IO.read)") during Phase 0, while printing the HTML deck works and keeps
// fonts embedded. The browser runs headless with background networking disabled and a
// throwaway profile, so it opens no listening sockets and triggers no firewall prompt.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MARP_VERSION = '4.5.1';
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const deckDir = join(repoRoot, 'docs', 'presentation');
const decks = ['en', 'fa'];
const rightToLeft = new Set(['fa']);

// Presenter notes live outside the slides, where the Marp theme cannot style them.
// For right-to-left decks the notes get RTL direction and the deck font, or Persian
// sentences would be laid out left-to-right in the presenter view.
const RTL_NOTES_STYLE =
  '<style id="patriki-rtl-notes">.bespoke-marp-note{direction:rtl;text-align:right;' +
  "font-family:'Vazirmatn Variable','Segoe UI',Tahoma,sans-serif;line-height:1.8}</style>";

const args = process.argv.slice(2);
const onlyIndex = args.indexOf('--only');
const selected = onlyIndex >= 0 ? [args[onlyIndex + 1]] : decks;
const buildPdf = !args.includes('--no-pdf');
if (selected.some((lang) => !decks.includes(lang))) {
  console.error(`--only expects one of: ${decks.join(', ')}`);
  process.exit(2);
}

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, { stdio: ['ignore', 'inherit', 'inherit'], ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited with status ${result.status}`);
}

function findBrowser() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates =
    {
      win32: [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      ],
      darwin: [
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
      ],
    }[process.platform] ?? [];
  const onPath = ['microsoft-edge', 'google-chrome', 'chromium', 'chromium-browser'].flatMap((name) =>
    (process.env.PATH ?? '').split(delimiter).map((dir) => join(dir, name)),
  );
  return [...candidates, ...onPath].find((path) => existsSync(path));
}

function quote(value) {
  return /[\s"]/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value;
}

function buildHtml(lang) {
  const source = `patriki-phase0.${lang}.md`;
  const output = `patriki-phase0.${lang}.html`;
  // The input file comes first: --theme-set is an array option and would swallow it.
  const marpArgs = [source, '--no-stdin', '--html', '--theme-set', 'theme/patriki.css', '-o', output];
  const startedAt = Date.now();
  const marp = process.env.MARP_CLI;
  const viaShell = process.platform === 'win32' && (!marp || /\.(cmd|bat)$/i.test(marp));
  if (viaShell) {
    // Windows .cmd shims (npx, local Marp) must run through the shell, as one quoted command line.
    const command = marp
      ? [marp, ...marpArgs]
      : ['npx', '--yes', `@marp-team/marp-cli@${MARP_VERSION}`, ...marpArgs];
    run(command.map(quote).join(' '), [], { cwd: deckDir, shell: true });
  } else if (marp) {
    run(marp, marpArgs, { cwd: deckDir });
  } else {
    run('npx', ['--yes', `@marp-team/marp-cli@${MARP_VERSION}`, ...marpArgs], { cwd: deckDir });
  }
  const htmlPath = join(deckDir, output);
  if (!existsSync(htmlPath) || statSync(htmlPath).mtimeMs < startedAt - 1000) {
    throw new Error(`Marp did not write ${output}`);
  }
  if (rightToLeft.has(lang)) {
    const html = readFileSync(htmlPath, 'utf8');
    if (!html.includes('id="patriki-rtl-notes"')) {
      writeFileSync(htmlPath, html.replace('</head>', `${RTL_NOTES_STYLE}</head>`));
    }
  }
  return htmlPath;
}

function printPdf(browser, htmlPath) {
  const pdfPath = htmlPath.replace(/\.html$/, '.pdf');
  const profile = mkdtempSync(join(tmpdir(), 'patriki-deck-print-'));
  try {
    run(browser, [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-sync',
      '--disable-component-update',
      '--disable-features=MediaRouter,DialMediaRouteProvider,WebRtcHideLocalIpsWithMdns,OptimizationHints,Translate',
      `--user-data-dir=${profile}`,
      '--no-pdf-header-footer',
      '--virtual-time-budget=6000',
      `--print-to-pdf=${pdfPath}`,
      pathToFileURL(htmlPath).href,
    ]);
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
  const pdf = readFileSync(pdfPath, 'latin1');
  const pages = (pdf.match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
  return { pdfPath, pages, bytes: statSync(pdfPath).size };
}

const browser = buildPdf ? findBrowser() : null;
if (buildPdf && !browser) {
  console.error('No Chromium-based browser found. Set CHROME_PATH or pass --no-pdf.');
  process.exit(1);
}

for (const lang of selected) {
  const htmlPath = buildHtml(lang);
  console.log(`HTML: ${htmlPath}`);
  if (buildPdf) {
    const { pdfPath, pages, bytes } = printPdf(browser, htmlPath);
    console.log(`PDF:  ${pdfPath} (${pages} pages, ${bytes} bytes)`);
  }
}
