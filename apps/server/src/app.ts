import { randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { Logger, type INestApplication, type LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { ErrorFilter } from './common/error.filter.js';
import type { AppConfig } from './config/config.js';
import { RedisStreamsIoAdapter } from './modules/sessions/redis-io.adapter.js';
import { RedisService } from './redis/redis.service.js';

/** Largest accepted JSON request body. Every API request is small. */
export const HTTP_BODY_LIMIT = '16kb';

export interface CreateAppOptions {
  readonly logger?: false | LogLevel[];
}

/** Builds the fully configured application (used by main.ts and by the integration tests). */
export async function createApp(
  config: AppConfig,
  options: CreateAppOptions = {},
): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), {
    bodyParser: false,
    logger: options.logger ?? ['log', 'warn', 'error'],
  });
  // JSON only, small bodies: other content types are not parsed at all.
  const httpLog = new Logger('HTTP');
  app.use((_request: unknown, response: ServerResponse, next: () => void) => {
    const requestId = randomUUID();
    response.setHeader('X-Request-Id', requestId);
    const start = Date.now();
    response.once('finish', () => {
      if (response.statusCode >= 400)
        httpLog.warn(
          JSON.stringify({
            event: 'http.error',
            requestId,
            status: response.statusCode,
            durationMs: Date.now() - start,
          }),
        );
    });
    next();
  });
  app.useBodyParser('json', { limit: HTTP_BODY_LIMIT });
  app.disable('x-powered-by');
  if (config.trustedProxyIps.length) app.set('trust proxy', [...config.trustedProxyIps]);
  app.use(
    helmet({
      // An API serves no HTML: forbid everything a browser could do with a response.
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.enableCors({
    origin: [...config.corsOrigins],
    methods: ['GET', 'POST'],
    allowedHeaders: ['authorization', 'content-type'],
    credentials: false,
    exposedHeaders: ['x-request-id'],
    maxAge: 600,
  });
  app.useGlobalFilters(new ErrorFilter());
  app.useWebSocketAdapter(
    new RedisStreamsIoAdapter(app, app.get(RedisService).adapterClient, config.corsOrigins),
  );
  app.enableShutdownHooks();
  return app;
}
