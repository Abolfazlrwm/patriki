import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';

/** Preview/e2e port; overridable with PATRIKI_PREVIEW_PORT (also read by playwright.config.ts). */
const PREVIEW_PORT = Number(process.env['PATRIKI_PREVIEW_PORT'] ?? 4317);

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/**
 * Content Security Policy for production builds (SECURITY.md). Development builds skip it because
 * Vite's hot reload injects inline scripts. Inline style attributes are allowed for layout values.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data:",
  "worker-src 'self' blob:",
  // ipc: and http://ipc.localhost are Tauri's IPC endpoints (desktop shell); harmless in browsers.
  "connect-src 'self' ipc: http://ipc.localhost ws: wss:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'patriki-csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        injectTo: 'head-prepend',
      },
    ],
  };
}

// Workspace packages are consumed from their TypeScript sources ("source" export condition).
// The game server (accounts, rooms, catalog) is reached same-origin: /api/* and the Socket.IO
// endpoint are proxied to the local server, as a production reverse proxy would do.
const SERVER = 'http://127.0.0.1:3317';
const accountProxy = {
  '/api/': { target: SERVER, rewrite: (path: string) => path.slice(4) },
  '/socket.io': { target: SERVER, ws: true },
};
export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: { conditions: ['source', ...defaultClientConditions] },
  worker: { format: 'es' },
  // Relative asset URLs so the same build works on http(s), tauri:// and https://localhost (Capacitor).
  base: './',
  build: {
    target: 'es2023',
    // Production web, Tauri and Capacitor all consume this build. Maps stay out of packages.
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // The catalog reads all bilingual titles. A single dictionary avoids 30 startup requests.
            { name: 'game-messages', test: /[\\/]games[\\/][\w-]+[\\/]src[\\/]i18n[\\/]/ },
            { name: 'react-runtime', test: /[\\/]node_modules[\\/](?:react-dom|react|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  // Dedicated ports (not Vite's defaults) so another local project can never be mistaken for this one.
  server: { proxy: accountProxy, host: '127.0.0.1', port: 5317, strictPort: true },
  // PATRIKI_PREVIEW_PORT moves the preview (and the e2e tests) off 4317 when another local app holds it.
  preview: { proxy: accountProxy, host: '127.0.0.1', port: PREVIEW_PORT, strictPort: true },
});
