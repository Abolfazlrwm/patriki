import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import { RedisService, type RedisClient } from '../../redis/redis.service.js';

const channel = 'patriki:authority:commits:v1';
const notice = z
  .object({
    instance: z.uuid(),
    sessionId: z.uuid(),
    seq: z.number().int().nonnegative(),
    terminal: z.boolean(),
  })
  .strict();
type CommitNotice = z.output<typeof notice>;

/** Pub/sub carries only an invalidation hint. Lost or duplicate notifications cannot change a
 * match: nodes reconcile from the durable log, also checking its sequence at transport heartbeat. */
@Injectable()
export class SessionFanout implements OnModuleInit, OnModuleDestroy {
  private readonly instance = randomUUID();
  private readonly logger = new Logger('SessionFanout');
  private readonly subscriber: RedisClient;
  private sink?: (event: CommitNotice) => Promise<void>;

  constructor(private readonly redis: RedisService) {
    this.subscriber = redis.client.duplicate();
    this.subscriber.on('error', () => this.logger.error('Authority subscription unavailable'));
  }
  async onModuleInit() {
    await this.subscriber.connect();
    await this.subscriber.subscribe(channel, (raw) => {
      if (raw.length > 256) return;
      try {
        const event = notice.safeParse(JSON.parse(raw));
        if (event.success && event.data.instance !== this.instance) {
          void this.sink?.(event.data).catch(() => this.logger.error('Commit reconciliation failed'));
        }
      } catch {
        /* Malformed internal hints are ignored, never treated as actions. */
      }
    });
  }
  listen(sink: (event: CommitNotice) => Promise<void>) {
    this.sink = sink;
  }
  async announce(sessionId: string, seq: number, terminal: boolean) {
    try {
      await this.redis.client.publish(
        channel,
        JSON.stringify({ instance: this.instance, sessionId, seq, terminal }),
      );
    } catch {
      this.logger.warn('Commit notification delayed; heartbeat will reconcile');
    }
  }
  async onModuleDestroy() {
    if (this.subscriber.isOpen) await this.subscriber.close();
  }
}
