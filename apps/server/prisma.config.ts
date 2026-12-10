import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma 7 does not load .env files itself. Node's built-in loader avoids a dotenv dependency;
// variables already set in the environment (CI, tests) take precedence.
if (existsSync('.env')) process.loadEnvFile('.env');

// `prisma generate` needs no database, so the datasource is only configured when DATABASE_URL is
// set. Migration commands without it fail with Prisma's own "datasource url" error.
const url = process.env['DATABASE_URL'];

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  ...(url ? { datasource: { url } } : {}),
});
