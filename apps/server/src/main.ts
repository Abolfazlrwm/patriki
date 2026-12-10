import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config/config.js';

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const app = await createApp(config);
  await app.listen(config.port, config.host);
  new Logger('patriki').log(`Server listening on http://${config.host}:${config.port} (${config.env})`);
}

main().catch((error: unknown) => {
  // Configuration problems are expected operator errors: print them without a stack trace.
  if (error instanceof ConfigError) console.error(error.message);
  else console.error('Server startup failed; check service readiness and configuration.');
  process.exitCode = 1;
});
