#!/usr/bin/env node
// Migration safety check against a disposable PostgreSQL database (never DATABASE_URL).
//
//   node scripts/check-migration-upgrade.mjs [--from v0.3.0]
//
// 1. Fresh install: an empty scratch database is migrated with the current migrations and must
//    then match prisma/schema.prisma exactly (no drift).
// 2. Upgrade: a second scratch database is migrated with the migrations of the given Git ref (the
//    previous release), seeded with representative records, then migrated with the current
//    migrations. The records must be unchanged afterwards and the schema must again match.
//
// ADMIN_DATABASE_URL (default: the local development server from compose.dev.yml) must point to a
// role that may create databases. Only databases named patriki_migration_*_test are created and
// dropped. Run from apps/server.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const serverRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(serverRoot, '..', '..');
const fromIndex = process.argv.indexOf('--from');
const fromRef = fromIndex > 0 ? process.argv[fromIndex + 1] : 'v0.3.0';
const admin = new URL(
  process.env['ADMIN_DATABASE_URL'] ?? 'postgresql://patriki:patriki-dev-only@127.0.0.1:55418/postgres',
);
const prismaCli = resolve(serverRoot, 'node_modules', 'prisma', 'build', 'index.js');

const urlFor = (database) => {
  const url = new URL(admin);
  url.pathname = `/${database}`;
  return url.toString();
};
async function withClient(url, run) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}
async function recreate(database) {
  if (!/^patriki_migration_[a-z]+_test$/.test(database)) throw new Error(`Refusing to touch ${database}`);
  await withClient(admin.toString(), async (client) => {
    await client.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${database}`);
  });
}
async function drop(database) {
  await withClient(admin.toString(), (client) =>
    client.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`),
  );
}
function prisma(args, databaseUrl, config) {
  return execFileSync(process.execPath, [prismaCli, ...args, ...(config ? ['--config', config] : [])], {
    cwd: serverRoot,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
function assertNoDrift(databaseUrl, label) {
  // Exit code 0: the migrated database is exactly the schema in prisma/schema.prisma (2 = drift).
  prisma(
    ['migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--exit-code'],
    databaseUrl,
  );
  console.log(`PASS ${label}: migrated database matches prisma/schema.prisma (no drift)`);
}

/** Writes the migrations of a Git ref to a temporary folder with a standalone Prisma config. */
function exportMigrations(ref) {
  const folder = mkdtempSync(join(tmpdir(), 'patriki-migrations-'));
  const prefix = 'apps/server/prisma/';
  const files = execFileSync('git', ['ls-tree', '-r', '--name-only', ref, `${prefix}`], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((path) => path.startsWith(`${prefix}migrations/`) || path === `${prefix}schema.prisma`);
  for (const path of files) {
    const target = join(folder, path.slice(prefix.length));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, execFileSync('git', ['show', `${ref}:${path}`], { cwd: repoRoot }));
  }
  const config = join(folder, 'prisma.config.mjs');
  // A plain object is a valid Prisma config; the datasource URL comes from the environment.
  const paths = { schema: join(folder, 'schema.prisma'), migrations: join(folder, 'migrations') };
  writeFileSync(
    config,
    `export default {\n  schema: ${JSON.stringify(paths.schema)},\n  migrations: { path: ${JSON.stringify(
      paths.migrations,
    )} },\n  datasource: { url: process.env.DATABASE_URL },\n};\n`,
  );
  return { folder, config, count: files.filter((path) => path.endsWith('migration.sql')).length };
}

const SNAPSHOT = {
  users: 'SELECT id, kind, role, status, created_at FROM users ORDER BY id',
  email_credentials:
    'SELECT user_id, email, password_hash, email_verified_at FROM email_credentials ORDER BY user_id',
  user_profiles: 'SELECT user_id, display_name FROM user_profiles ORDER BY user_id',
  auth_sessions: 'SELECT id, user_id, expires_at, revoked_at FROM auth_sessions ORDER BY id',
  rooms: 'SELECT id, code, game_id, host_user_id, status, max_players, config FROM rooms ORDER BY id',
  room_members: 'SELECT room_id, user_id, seat FROM room_members ORDER BY room_id, user_id',
  games: 'SELECT id, enabled, min_client_version FROM games ORDER BY id',
};
async function snapshot(url) {
  return withClient(url, async (client) => {
    const result = {};
    for (const [table, sql] of Object.entries(SNAPSHOT)) result[table] = (await client.query(sql)).rows;
    return JSON.stringify(result);
  });
}
async function seed(url) {
  await withClient(url, async (client) => {
    const users = [];
    for (const [index, name] of ['Ada', 'سارا', 'Lin'].entries()) {
      const { rows } = await client.query(
        `INSERT INTO users (kind, updated_at) VALUES ('registered', now()) RETURNING id`,
      );
      const id = rows[0].id;
      users.push(id);
      await client.query(
        `INSERT INTO email_credentials (user_id, email, password_hash) VALUES ($1, $2, $3)`,
        [id, `player${index}@example.test`, `$argon2id$v=19$m=19456,t=2,p=1$placeholder${index}`],
      );
      await client.query(
        `INSERT INTO user_profiles (user_id, display_name, updated_at) VALUES ($1, $2, now())`,
        [id, name],
      );
      await client.query(
        `INSERT INTO auth_sessions (user_id, expires_at) VALUES ($1, now() + interval '30 days')`,
        [id],
      );
    }
    const { rows } = await client.query(
      `INSERT INTO rooms (code, game_id, host_user_id, max_players, config, updated_at)
       VALUES ('UPGRADE1', 'connect-four', $1, 2, '{"rows":6}', now()) RETURNING id`,
      [users[0]],
    );
    await client.query(`INSERT INTO room_members (room_id, user_id, seat) VALUES ($1, $2, 0), ($1, $3, 1)`, [
      rows[0].id,
      users[0],
      users[1],
    ]);
  });
}

const fresh = 'patriki_migration_fresh_test';
const upgrade = 'patriki_migration_upgrade_test';
const exported = exportMigrations(fromRef);
try {
  await recreate(fresh);
  prisma(['migrate', 'deploy'], urlFor(fresh));
  assertNoDrift(urlFor(fresh), 'fresh database');

  await recreate(upgrade);
  prisma(['migrate', 'deploy'], urlFor(upgrade), exported.config);
  console.log(`PASS ${fromRef}: applied its ${exported.count} migrations to an empty database`);
  await seed(urlFor(upgrade));
  const before = await snapshot(urlFor(upgrade));
  const output = prisma(['migrate', 'deploy'], urlFor(upgrade));
  const pending = /(\d+) migrations? found/.exec(output);
  console.log(
    `PASS upgrade ${fromRef} -> working tree: migrate deploy succeeded (${
      /No pending migrations/.test(output) ? 'no pending migrations' : 'applied new migrations'
    }${pending ? `, ${pending[1]} migrations in total` : ''})`,
  );
  prisma(['migrate', 'status'], urlFor(upgrade));
  console.log('PASS migrate status reports the upgraded database as up to date');
  const after = await snapshot(urlFor(upgrade));
  if (before !== after) throw new Error('Records changed during the upgrade');
  const counts = Object.fromEntries(
    Object.entries(JSON.parse(after)).map(([table, rows]) => [table, rows.length]),
  );
  console.log(`PASS records preserved across the upgrade: ${JSON.stringify(counts)}`);
  assertNoDrift(urlFor(upgrade), 'upgraded database');
} catch (error) {
  console.error(`FAIL ${error instanceof Error ? error.message : String(error)}`);
  if (error && typeof error === 'object' && 'stderr' in error) console.error(String(error.stderr));
  process.exitCode = 1;
} finally {
  await drop(fresh).catch(() => undefined);
  await drop(upgrade).catch(() => undefined);
  rmSync(exported.folder, { recursive: true, force: true });
}
