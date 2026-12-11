// A bounded normal-game workload, not a public endpoint benchmark. Run after the production
// server build and migrate a disposable local database. No sessions or credentials are printed.
import 'reflect-metadata';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createApp } from '../dist/app.js';
import { loadConfig } from '../dist/config/config.js';

const root = resolve(import.meta.dirname, '../../..');
const databaseUrl = process.env['TEST_DATABASE_URL'];
const redisUrl = process.env['TEST_REDIS_URL'];
if (!databaseUrl || !redisUrl)
  throw new Error('Set TEST_DATABASE_URL and TEST_REDIS_URL for an isolated local test.');
const db = new URL(databaseUrl);
if (
  db.hostname !== '127.0.0.1' ||
  !/^[a-zA-Z0-9_]+_test$/.test(db.pathname.slice(1)) ||
  new URL(redisUrl).hostname !== '127.0.0.1'
) {
  throw new Error('Only loopback services and a disposable test database are allowed');
}
const config = loadConfig({
  NODE_ENV: 'test',
  DATABASE_URL: databaseUrl,
  REDIS_URL: redisUrl,
  AUTH_JWT_SECRET: randomBytes(32).toString('hex'),
  AUTH_DEV_GUEST_ENABLED: 'true',
  AUTH_GUEST_BURST: '100',
  HTTP_RATE_LIMIT_PER_MINUTE: '1000',
});
const servers = [];
try {
  for (let index = 0; index < 2; index += 1) {
    const app = await createApp(config, { logger: false });
    servers.push(app);
    await app.listen(0, '127.0.0.1');
  }
  mkdirSync(join(root, '.cache'), { recursive: true });
  const addresses = await Promise.all(servers.map((app) => app.getUrl()));
  const result = join(root, '.cache', 'online-capacity.json');
  const args = [
    join(import.meta.dirname, 'spike-sp07.mjs'),
    ...addresses,
    '--test-db-env',
    result,
    '--load-only',
  ];
  const child = spawn(process.execPath, args, {
    env: { ...process.env, SP07_GAMES: '16', SP07_CONCURRENCY: '4' },
    stdio: 'inherit',
  });
  const code = await new Promise((resolveCode, reject) => {
    child.once('exit', resolveCode);
    child.once('error', reject);
  });
  if (code !== 0) throw new Error('Local workload failed');
} finally {
  await Promise.all(servers.map((app) => app.close()));
}
