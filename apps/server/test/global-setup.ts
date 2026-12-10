/**
 * Integration tests need PostgreSQL and Redis (infrastructure/docker/compose.dev.yml). This setup
 * migrates a separate test database. When either service is unreachable, the integration suites
 * are reported as SKIPPED with a warning; they are never counted as passing. With
 * TEST_REQUIRE_SERVICES=true (set in CI) an unreachable service fails the run instead, so a green
 * CI job always includes the integration suites.
 */
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createClient } from 'redis';
import type { TestProject } from 'vitest/node';

export const TEST_DATABASE_URL =
  process.env['TEST_DATABASE_URL'] ?? 'postgresql://patriki:patriki-dev-only@127.0.0.1:55418/patriki_test';
export const TEST_REDIS_URL = process.env['TEST_REDIS_URL'] ?? 'redis://127.0.0.1:56418/1';
const REQUIRE_SERVICES = process.env['TEST_REQUIRE_SERVICES'] === 'true';

/**
 * The integration suites migrate the database and TRUNCATE every user table between tests. Refuse
 * any database whose name does not end in `_test`, so a TEST_DATABASE_URL copied from a real
 * deployment (DATABASE_URL) can never wipe accounts, matches or ratings.
 */
export function assertDisposableTestDatabase(url: string): void {
  let name: string;
  try {
    name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  } catch {
    throw new Error('[patriki] TEST_DATABASE_URL is not a valid PostgreSQL URL');
  }
  if (!/^[A-Za-z0-9_]+_test$/.test(name)) {
    throw new Error(
      `[patriki] Refusing to run integration tests against database "${name}": the tests delete all data, so the database name must end in _test.`,
    );
  }
}

declare module 'vitest' {
  export interface ProvidedContext {
    integration: boolean;
    databaseUrl: string;
    redisUrl: string;
  }
}

async function reachable(): Promise<string | null> {
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL, connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
    await client.query('SELECT 1');
  } catch (error) {
    return `PostgreSQL at ${new URL(TEST_DATABASE_URL).host}: ${error instanceof Error ? error.message : String(error)}`;
  } finally {
    await client.end().catch(() => undefined);
  }
  const redis = createClient({
    url: TEST_REDIS_URL,
    socket: { connectTimeout: 3000, reconnectStrategy: false },
  });
  redis.on('error', () => undefined);
  try {
    await redis.connect();
    await redis.ping();
  } catch (error) {
    return `Redis at ${new URL(TEST_REDIS_URL).host}: ${error instanceof Error ? error.message : String(error)}`;
  } finally {
    if (redis.isOpen) await redis.close();
  }
  return null;
}

export default async function setup(project: TestProject): Promise<void> {
  assertDisposableTestDatabase(TEST_DATABASE_URL);
  const problem = await reachable();
  project.provide('databaseUrl', TEST_DATABASE_URL);
  project.provide('redisUrl', TEST_REDIS_URL);
  if (problem && REQUIRE_SERVICES) {
    throw new Error(`[patriki] Integration services required (TEST_REQUIRE_SERVICES=true): ${problem}`);
  }
  if (problem) {
    console.warn(
      `\n[patriki] Integration tests SKIPPED (not passed): ${problem}\n  Start the services with: docker compose -f infrastructure/docker/compose.dev.yml up -d --wait\n`,
    );
    project.provide('integration', false);
    return;
  }
  const serverRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const prismaCli = resolve(serverRoot, 'node_modules', 'prisma', 'build', 'index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: serverRoot,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'pipe',
  });
  project.provide('integration', true);
}
