import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { LIMITS } from '@patriki/protocol';
import { createAdapter } from '@socket.io/redis-streams-adapter';
import type { Server, ServerOptions } from 'socket.io';
import type { RedisClient } from '../../redis/redis.service.js';

/**
 * Socket.IO server options for patriki: WebSocket transport only, the protocol's message size
 * limit, the configured CORS allowlist, and the Redis Streams adapter so broadcasts reach sockets
 * on every server instance.
 */
export class RedisStreamsIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly redis: RedisClient,
    private readonly corsOrigins: readonly string[],
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const merged: Partial<ServerOptions> = {
      ...options,
      transports: ['websocket'],
      maxHttpBufferSize: LIMITS.onlineMessageMaxBytes,
      cors: { origin: [...this.corsOrigins], credentials: false },
      // Clients send their token in the handshake; no cookies are used.
      cookie: false,
    };
    // socket.io types ServerOptions with every field required, but fills in defaults for omitted ones.
    const server: Server = super.createIOServer(port, merged as ServerOptions);
    server.adapter(createAdapter(this.redis));
    return server;
  }
}
