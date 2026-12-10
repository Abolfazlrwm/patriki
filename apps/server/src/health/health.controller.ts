import { Controller, Get, HttpStatus, Logger, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../database/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';

interface HealthResponse {
  status(code: number): HealthResponse;
  json(body: unknown): void;
}

const CHECK_TIMEOUT_MS = 2_000;
const logger = new Logger('Health');

/** Liveness (`/health`) and readiness (`/health/ready`, checks PostgreSQL and Redis). */
@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(@Res() response: HealthResponse): Promise<void> {
    const [database, redis] = await Promise.all([
      check('database', async () => {
        await this.prisma.$queryRaw`SELECT 1`;
      }),
      check('redis', async () => {
        if ((await this.redis.client.ping()) !== 'PONG') throw new Error('Unexpected PING reply');
      }),
    ]);
    const ready = database && redis;
    response.status(ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).json({
      status: ready ? 'ready' : 'unavailable',
      checks: { database: database ? 'up' : 'down', redis: redis ? 'up' : 'down' },
    });
  }
}

async function check(name: string, probe: () => Promise<void>): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), CHECK_TIMEOUT_MS);
  });
  try {
    await Promise.race([probe(), timeout]);
    return true;
  } catch (error) {
    // Details go to the log only; the public response just says which dependency is down.
    logger.warn(
      `Readiness check failed for ${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return false;
  } finally {
    clearTimeout(timer);
  }
}
