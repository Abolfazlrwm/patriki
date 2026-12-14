// Copies the production web build (apps/web/dist) into apps/desktop/frontend-dist for packaging,
// leaving out source maps and their sourceMappingURL comments: the installers ship only what the
// app runs. The web build disables maps as well. Run by `build:desktop` before `tauri build`.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, '..', '..', 'web', 'dist');
const target = join(here, '..', 'frontend-dist');
if (!existsSync(join(source, 'index.html')))
  throw new Error('Build the web app first (apps/web/dist is missing).');

rmSync(target, { recursive: true, force: true });
cpSync(source, target, { recursive: true, filter: (path) => !path.endsWith('.map') });

const MAP_COMMENT = /\n?\/[/*][#@] sourceMappingURL=[^\n]*?(\*\/)?\s*$/;
let stripped = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(js|css)$/.test(name)) {
      const text = readFileSync(path, 'utf8');
      const clean = text.replace(MAP_COMMENT, '\n');
      if (clean !== text) {
        writeFileSync(path, clean);
        stripped += 1;
      }
    }
  }
};
walk(target);
const leftover = [];
const find = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) find(path);
    else if (name.endsWith('.map')) leftover.push(relative(target, path));
  }
};
find(target);
if (leftover.length > 0) throw new Error(`Source maps left in the desktop frontend: ${leftover.join(', ')}`);
console.log(
  `Prepared ${relative(process.cwd(), target)} without source maps (${stripped} map references removed).`,
);
