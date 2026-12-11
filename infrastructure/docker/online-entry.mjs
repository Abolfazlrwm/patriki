import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

// Docker secrets are never command-line arguments or build inputs. Do not print configuration.
const secret = (name) => {
  const value = readFileSync(`/run/secrets/${name}`, 'utf8').trimEnd();
  if (!value || value.includes('\n')) throw new Error(`Invalid secret file: ${name}`);
  return value;
};
const migration = process.argv[2] === 'migrate';
if (!migration && process.argv[2] !== 'server') throw new Error('Unknown entry point');
const db = new URL('postgresql://postgres:5432/patriki');
db.username = migration ? 'patriki_owner' : 'patriki_api';
db.password = encodeURIComponent(secret(migration ? 'db_owner' : 'db_api'));
process.env.DATABASE_URL = db.href;
if (migration) {
  const cli = spawn(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    stdio: 'inherit',
  });
  process.once('SIGTERM', () => cli.kill('SIGTERM'));
  const status = await new Promise((resolveCode, reject) => {
    cli.once('error', reject);
    cli.once('exit', resolveCode);
  });
  if (status !== 0) {
    process.exitCode = status ?? 1;
  } else {
    // Default table grants apply to newly created tables, including Prisma's own history.
    // Run as the migration owner, every deployment, before the API may start.
    const requireServer = createRequire(join(process.cwd(), 'package.json'));
    const { Client } = requireServer('pg');
    const connection = new Client({ connectionString: db.href });
    try {
      await connection.connect();
      await connection.query(`
        REVOKE ALL PRIVILEGES ON TABLE public._prisma_migrations FROM patriki_api;
        REVOKE UPDATE, DELETE, TRUNCATE ON TABLE
          public.game_actions, public.match_results, public.rating_history, public.audit_log
          FROM patriki_api;
      `);
    } finally {
      await connection.end();
    }
  }
} else {
  const redis = new URL('redis://redis:6379/0');
  redis.username = 'default';
  redis.password = encodeURIComponent(secret('redis_password'));
  process.env.REDIS_URL = redis.href;
  process.env.AUTH_JWT_SECRET = secret('jwt_key');
  for (const key of ['AUTH_SENDMAIL_PATH', 'AUTH_MAIL_FROM']) {
    if (!process.env[key]) delete process.env[key];
  }
  await import('/srv/dist/main.js');
}
