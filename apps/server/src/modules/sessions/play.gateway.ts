import { Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayDisconnect,
  type OnGatewayInit,
} from '@nestjs/websockets';
import { TokenBucket, type Delivery } from '@patriki/net/authority';
import {
  ERROR_CODES,
  PROTOCOL_VERSION,
  RATE_LIMITS,
  validateClientMessage,
  type ServerMessage,
} from '@patriki/protocol';
import type { Namespace, Socket } from 'socket.io';
import { InvalidTokenError, TokenService } from '../../auth/token.service.js';
import { SessionEvents } from '../../auth/session-events.js';
import { UsersService } from '../../users/users.service.js';
import { AuthorityService } from './authority.service.js';

/** Per-connection state, created only after the handshake token was verified. */
interface ConnectionState {
  readonly token: string;
  readonly userId: string;
  readonly sessions: Set<string>;
  readonly actions: TokenBucket;
  readonly messages: TokenBucket;
  violations: number;
}

/** Sessions one connection may join at once, and rate-limit violations tolerated before disconnecting. */
const MAX_SESSIONS_PER_CONNECTION = 4;
const MAX_VIOLATIONS = 50;

const handshakeError = (code: string) => Object.assign(new Error(code), { data: { code } });

/**
 * Socket.IO endpoint for online play (namespace `/play`). Clients authenticate in the handshake
 * (`auth: { token }`); every message is a protocol v1 envelope on the `message` event and is
 * validated before use. The acting seat always comes from the database membership.
 */
@WebSocketGateway({ namespace: '/play' })
export class PlayGateway implements OnModuleDestroy, OnGatewayInit<Namespace>, OnGatewayDisconnect<Socket> {
  @WebSocketServer() private readonly namespace!: Namespace;
  readonly #logger = new Logger('PlayGateway');

  private unsubscribe?: () => void;
  onModuleDestroy() {
    this.unsubscribe?.();
  }

  constructor(
    private readonly events: SessionEvents,
    private readonly tokens: TokenService,
    private readonly users: UsersService,
    private readonly authority: AuthorityService,
  ) {}

  afterInit(namespace: Namespace): void {
    this.unsubscribe = this.events.listen((room) => namespace.in(room).disconnectSockets(true));
    this.authority.setDeliverySink((deliveries) => this.#deliver(deliveries));
    namespace.use((socket, next) => {
      this.#authenticate(socket).then(
        () => next(),
        (error: unknown) =>
          next(
            handshakeError(
              error instanceof Error && error.message === ERROR_CODES.authRequired
                ? ERROR_CODES.authRequired
                : ERROR_CODES.authInvalid,
            ),
          ),
      );
    });
  }

  async handleDisconnect(socket: Socket): Promise<void> {
    const state = stateOf(socket);
    if (!state) return;
    for (const sessionId of state.sessions) {
      try {
        this.#deliver(await this.authority.leave(sessionId, socket.id));
      } catch {
        this.#logger.error('Session leave failed');
      }
    }
  }

  @SubscribeMessage('message')
  async onMessage(@ConnectedSocket() socket: Socket, @MessageBody() payload: unknown): Promise<void> {
    const state = stateOf(socket);
    if (!state) {
      socket.disconnect(true);
      return;
    }
    try {
      await this.#handle(socket, state, payload);
    } catch {
      this.#logger.error('Message handling failed');
      this.#send(socket.id, { t: 'error', d: { code: ERROR_CODES.internal, retryable: true } });
    }
  }

  async #handle(socket: Socket, state: ConnectionState, payload: unknown): Promise<void> {
    const checked = validateClientMessage(payload);
    if (!checked.ok) {
      this.#violation(socket, state);
      this.#send(socket.id, { t: 'error', d: { code: checked.code, retryable: false } });
      return;
    }
    const message = checked.message;
    const bucket = message.t === 'session.action' ? state.actions : state.messages;
    if (!bucket.take(Date.now())) {
      this.#violation(socket, state);
      this.#send(socket.id, { t: 'error', d: { code: ERROR_CODES.rateLimited, retryable: true } });
      return;
    }
    try {
      await this.tokens.verify(state.token);
    } catch {
      socket.disconnect(true);
      return;
    }
    switch (message.t) {
      case 'hello':
        if (message.d.protocolVersion !== PROTOCOL_VERSION) {
          this.#send(socket.id, { t: 'error', d: { code: ERROR_CODES.protocolVersion, retryable: false } });
          socket.disconnect(true);
        }
        return;
      case 'ping':
        this.#send(socket.id, { t: 'pong', d: message.d });
        return;
      case 'session.join': {
        const { sessionId } = message.d;
        if (!state.sessions.has(sessionId) && state.sessions.size >= MAX_SESSIONS_PER_CONNECTION) {
          this.#send(socket.id, { t: 'error', d: { code: ERROR_CODES.joinRejected, retryable: false } });
          return;
        }
        const deliveries = await this.authority.join(sessionId, socket.id, state.userId);
        if (
          !deliveries.some(
            (delivery) => delivery.message.t === 'error' && delivery.connectionId === socket.id,
          )
        ) {
          state.sessions.add(sessionId);
        }
        this.#deliver(deliveries);
        return;
      }
      case 'session.action': {
        const { sessionId } = message.d;
        if (!state.sessions.has(sessionId)) {
          this.#send(socket.id, { t: 'error', d: { code: ERROR_CODES.notMember, retryable: false } });
          return;
        }
        this.#deliver(await this.authority.action(sessionId, socket.id, message.d, Date.now()));
        return;
      }
      case 'session.resync': {
        const { sessionId, lastSeq } = message.d;
        if (!state.sessions.has(sessionId)) {
          this.#send(socket.id, { t: 'error', d: { code: ERROR_CODES.notMember, retryable: false } });
          return;
        }
        this.#deliver(await this.authority.resync(sessionId, socket.id, lastSeq));
        return;
      }
    }
  }

  async #authenticate(socket: Socket): Promise<void> {
    const token: unknown = (socket.handshake.auth as Record<string, unknown> | undefined)?.['token'];
    if (typeof token !== 'string') throw handshakeError(ERROR_CODES.authRequired);
    let userId: string;
    try {
      const claims = await this.tokens.inspect(token);
      userId = claims.userId;
      if (claims.sessionId) {
        await socket.join([`auth:session:${claims.sessionId}`, `auth:user:${userId}`]);
        await this.tokens.verify(token);
      }
      const timer = setTimeout(() => socket.disconnect(true), Math.max(0, claims.expiresAt - Date.now()));
      socket.conn.once('close', () => clearTimeout(timer));
    } catch (error) {
      if (error instanceof InvalidTokenError) throw handshakeError(ERROR_CODES.authInvalid);
      throw error;
    }
    const user = await this.users.findActive(userId);
    if (!user) throw handshakeError(ERROR_CODES.authInvalid);
    const now = Date.now();
    const state: ConnectionState = {
      token,
      userId,
      sessions: new Set(),
      actions: new TokenBucket(RATE_LIMITS.actions.capacity, RATE_LIMITS.actions.refillPerSecond, now),
      messages: new TokenBucket(RATE_LIMITS.messages.capacity, RATE_LIMITS.messages.refillPerSecond, now),
      violations: 0,
    };
    connections.set(socket, state);
    // Engine.IO disconnects peers that stop answering transport pings. Only an authenticated,
    // still-connected socket can extend its already joined seats; a second device cannot shorten a lease.
    let renewing = false;
    const renew = setInterval(() => {
      if (renewing || !socket.connected || !state.sessions.size) return;
      renewing = true;
      void this.tokens
        .verify(token)
        .then(() => this.authority.heartbeat(userId, [...state.sessions]))
        .catch(() => socket.disconnect(true))
        .finally(() => {
          renewing = false;
        });
    }, 25_000);
    renew.unref();
    socket.conn.once('close', () => clearInterval(renew));
  }

  #violation(socket: Socket, state: ConnectionState): void {
    state.violations += 1;
    if (state.violations > MAX_VIOLATIONS) {
      this.#logger.warn('Disconnecting a connection after repeated protocol or rate-limit violations');
      socket.disconnect(true);
    }
  }

  #deliver(deliveries: readonly Delivery[]): void {
    for (const delivery of deliveries) this.#send(delivery.connectionId, delivery.message);
  }

  #send(connectionId: string, message: ServerMessage): void {
    this.namespace.to(connectionId).emit('message', message);
  }
}

const connections = new WeakMap<Socket, ConnectionState>();
function stateOf(socket: Socket): ConnectionState | undefined {
  return connections.get(socket);
}
