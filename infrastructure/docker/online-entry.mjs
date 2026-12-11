import { readFileSync } from 'node:fs';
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
  cli.once('error', () => {
    process.exitCode = 1;
  });
  cli.once('exit', (code) => {
    process.exitCode = code ?? 1;
  });
  process.once('SIGTERM', () => cli.kill('SIGTERM'));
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
