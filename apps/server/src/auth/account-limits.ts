import { createHmac } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ApiError } from '../common/errors.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { RedisService } from '../redis/redis.service.js';

const increment = `local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n`;
@Injectable()
export class AccountLimits {
  constructor(
    private readonly redis: RedisService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}
  async take(scope: string, value: string, limit: number, seconds: number): Promise<void> {
    const hash = createHmac('sha256', this.config.auth.jwtSecret).update(`${scope}:${value}`).digest('hex');
    const count = await this.redis.client.eval(increment, {
      keys: [`patriki:auth:${hash}`],
      arguments: [String(seconds)],
    });
    if (typeof count !== 'number' || count > limit) throw new ApiError(429, 'rate-limited');
  }
}
