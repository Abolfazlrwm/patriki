// Phase 1 spike harness for the desktop WebView (SP-03, SP-05, SP-08), run against the real app.
//
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9333'
//   Start-Process apps/desktop/src-tauri/target/release/patriki-desktop.exe
//   node apps/desktop/scripts/spike-webview2.mjs <result.json> [persian-screenshot.png]
//
// SP-03: can the WebView itself open ws:// to a host (here a loopback echo server) and keep 1,000
//        messages in order? SP-05: storage persistence and IndexedDB. SP-08: Persian formatting.
/* global document, indexedDB, location -- used inside page.evaluate(), which runs in the WebView */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { WebSocketServer } from 'ws';

const [resultPath, screenshotPath] = process.argv.slice(2);
if (!resultPath) throw new Error('usage: spike-webview2.mjs <result.json> [screenshot.png]');

// Loopback echo server: binding 127.0.0.1 only avoids a firewall prompt (LAN binding is SP-01).
const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
await new Promise((resolve) => server.once('listening', resolve));
server.on('connection', (socket) => socket.on('message', (data) => socket.send(data.toString())));
const port = server.address().port;

const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const page = browser.contexts()[0]?.pages()[0];
if (!page) throw new Error('No WebView2 page found');
await page.waitForSelector('h1');

const sp03 = await page.evaluate(async (target) => {
  const started = performance.now();
  const socket = new WebSocket(target);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('WebSocket failed to open'));
  });
  const opened = performance.now();
  const received = [];
  const done = new Promise((resolve) => {
    socket.onmessage = (event) => {
      received.push(Number(event.data));
      if (received.length === 1000) resolve();
    };
  });
  for (let index = 0; index < 1000; index += 1) socket.send(String(index));
  await done;
  socket.close();
  const inOrder = received.every((value, index) => value === index);
  return {
    url: target,
    openMs: Math.round(opened - started),
    roundTrip1000Ms: Math.round(performance.now() - opened),
    inOrder,
    count: received.length,
  };
}, `ws://127.0.0.1:${port}`);

const sp05 = await page.evaluate(async () => {
  const persistedBefore = await navigator.storage.persisted();
  const persist = await navigator.storage.persist();
  const estimate = await navigator.storage.estimate();
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('patriki-spike', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('kv');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put({ savedAt: Date.now() }, 'probe');
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  const readBack = await new Promise((resolve) => {
    const request = db.transaction('kv').objectStore('kv').get('probe');
    request.onsuccess = () => resolve(Boolean(request.result));
  });
  db.close();
  return {
    origin: location.origin,
    persistedBefore,
    persistGranted: persist,
    quotaMb: Math.round(estimate.quota / 1048576),
    usageKb: Math.round(estimate.usage / 1024),
    indexedDbRoundTrip: readBack,
  };
});

const sp08 = await page.evaluate(async () => {
  const date = new Date(Date.UTC(2026, 11, 10, 12));
  const plural = new Intl.PluralRules('fa');
  document.documentElement.lang = 'fa';
  await document.fonts.ready;
  return {
    number: new Intl.NumberFormat('fa').format(1234567.89),
    percent: new Intl.NumberFormat('fa', { style: 'percent' }).format(0.25),
    solarHijri: new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'full', timeZone: 'UTC' }).format(
      date,
    ),
    defaultCalendar: new Intl.DateTimeFormat('fa-IR').resolvedOptions().calendar,
    plural: { one: plural.select(1), two: plural.select(2), zero: plural.select(0) },
    segmenter: typeof Intl.Segmenter === 'function',
    listFormat: new Intl.ListFormat('fa', { type: 'conjunction' }).format(['علی', 'مریم', 'سارا']),
    fontLoaded: document.fonts.check('16px "Vazirmatn Variable"'),
    userAgent: navigator.userAgent,
  };
});

// Persian UI screenshot: switch the app language through its own toggle.
let persianUi = null;
if (screenshotPath) {
  await page.evaluate(() => {
    location.hash = '#/';
  });
  const toggle = page.getByRole('button', { name: 'فارسی' });
  if (await toggle.count()) await toggle.click();
  await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  persianUi = await page.evaluate(() => ({
    dir: document.documentElement.dir,
    lang: document.documentElement.lang,
    heading: document.querySelector('h1')?.textContent,
  }));
  await page.screenshot({ path: screenshotPath });
  // Restore English for the next run.
  await page.getByRole('button', { name: 'English' }).click();
}

const result = {
  measuredAt: new Date().toISOString(),
  shell: 'Tauri 2.13 / WebView2',
  sp03,
  sp05,
  sp08,
  persianUi,
};
writeFileSync(resultPath, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
await browser.close();
server.close();
