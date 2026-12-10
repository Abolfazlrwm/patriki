import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { createClient } from 'redis';
import { APP_CONFIG, type AppConfig } from '../config/config.js';

export type RedisClient = ReturnType<typeof createClient>;

/**
 * Redis connections: `client` for commands (snapshot cache, readiness) and a dedicated connection
 * for the Socket.IO Redis Streams adapter, whose blocking reads must not delay other commands.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  readonly client: RedisClient;
  readonly adapterClient: RedisClient;
  readonly #logger = new Logger('Redis');

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.client = createClient({
      url: config.redisUrl,
      disableOfflineQueue: true,
      socket: {
        connectTimeout: 3000,
        reconnectStrategy: (retries) => (retries >= 5 ? false : Math.min(250 * (retries + 1), 1000)),
      },
    });
    this.adapterClient = this.client.duplicate();
    for (const connection of [this.client, this.adapterClient]) {
      // Without an error listener a dropped connection would crash the process.
      connection.on('error', () => this.#logger.error('Redis connection unavailable'));
    }
  }

  async onModuleInit(): Promise<void> {
    await Promise.all([this.client.connect(), this.adapterClient.connect()]);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.client.close(), this.adapterClient.close()]);
  }
}
