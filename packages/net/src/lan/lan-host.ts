/**
 * LAN host authority (HYBRID_NETWORKING.md §6). The host device's JavaScript runs the session; the
 * native layer (Tauri/Rust or Capacitor/Kotlin) only accepts sockets and relays text frames through
 * a {@link LanServerDriver}. Peers must complete a `hello` handshake with the room code or the QR
 * join token before they can do anything else. LAN results are never verified (no ratings).
 */
import {
  createSession,
  randomId,
  randomSeed,
  type GameDefinition,
  type GameEvent,
  type GamePlayer,
  type RngSeed,
  type SeatIndex,
} from '@patriki/game-sdk';
import {
  decodeClientFrame,
  encodeFrame,
  ERROR_CODES,
  generateRoomCode,
  generateToken,
  LIMITS,
  PROTOCOL_VERSION,
  RATE_LIMITS,
  type Hello,
  type ServerMessage,
} from '@patriki/protocol';
import { SessionHost, type Delivery } from '../authority/session-host.js';
import { TokenBucket } from '../rate-limit.js';
import { deliverLater, systemScheduler, type Scheduler } from '../scheduler.js';
import { Listeners, type ClientTransport } from '../transport.js';

/** One accepted socket, provided by the platform's native LAN server. */
export interface LanPeer {
  readonly id: string;
  readonly remoteAddress: string;
  send(text: string): void;
  close(code: number, reason: string): void;
  onMessage(handler: (text: string) => void): void;
  onClose(handler: () => void): void;
}

/** Native socket server (implemented by `@patriki/platform` adapters and by test doubles). */
export interface LanServerDriver {
  start(
    onPeer: (peer: LanPeer) => void,
  ): Promise<{ readonly port: number; readonly addresses: readonly string[] }>;
  stop(): Promise<void>;
}

export interface LanHostOptions<C, S, A, V, E extends GameEvent> {
  readonly definition: GameDefinition<C, S, A, V, E>;
  /** Seat 0 is the host's own player; other seats are filled by joining peers in order. */
  readonly players: readonly GamePlayer[];
  readonly hostName: string;
  readonly config?: unknown;
  readonly seed?: RngSeed;
  readonly sessionId?: string;
  readonly scheduler?: Scheduler;
  /** Seats reserved for disconnected peers before they are released (default 90 s). */
  readonly reconnectGraceMs?: number;
}

interface PeerState {
  readonly peer: LanPeer;
  readonly messages: TokenBucket;
  readonly actions: TokenBucket;
  seat: SeatIndex | null;
  joined: boolean;
  resumeToken: string | null;
}

const HOST_CONNECTION = 'lan-host-local';
const CLOSE_POLICY = 4008;
const CLOSE_PROTOCOL = 4002;

export class LanHostAuthority<C, S, A, V, E extends GameEvent> {
  readonly host: SessionHost<C, S, A, V, E>;
  readonly roomCode: string;
  #joinToken: string;
  readonly #options: LanHostOptions<C, S, A, V, E>;
  readonly #scheduler: Scheduler;
  readonly #peers = new Map<string, PeerState>();
  readonly #resumable = new Map<string, SeatIndex>();
  readonly #joinBuckets = new Map<string, TokenBucket>();
  readonly #toHostClient = new Listeners<ServerMessage>();

  constructor(options: LanHostOptions<C, S, A, V, E>) {
    this.#options = options;
    this.#scheduler = options.scheduler ?? systemScheduler;
    const session = createSession({
      id: options.sessionId ?? randomId(),
      definition: options.definition,
      config: options.config ?? options.definition.config.defaults,
      players: options.players,
      seed: options.seed ?? randomSeed(),
      now: this.#scheduler.now(),
    });
    this.host = new SessionHost(session, { mode: 'lan', verified: false });
    this.roomCode = generateRoomCode();
    this.#joinToken = generateToken();
  }

  get sessionId(): string {
    return this.host.session.id;
  }

  /** Embedded in the QR invitation together with the host addresses and port. */
  get joinToken(): string {
    return this.#joinToken;
  }

  /** Invalidates the current QR code (the room code stays valid). */
  rotateJoinToken(): string {
    this.#joinToken = generateToken();
    return this.#joinToken;
  }

  /** The host player's own connection (seat 0), without a network hop. */
  connectLocal(): ClientTransport {
    return {
      send: (message) => {
        deliverLater(() => {
          const checked = decodeClientFrame(encodeFrame(message));
          if (!checked.ok) return;
          const now = this.#scheduler.now();
          if (checked.message.t === 'session.join') {
            this.#deliver(
              this.host.join({ connectionId: HOST_CONNECTION, viewer: { kind: 'seat', seat: 0 } }),
            );
          } else if (checked.message.t === 'session.action') {
            this.#deliver(this.host.handleAction(HOST_CONNECTION, checked.message.d, now));
          } else if (checked.message.t === 'session.resync') {
            this.#deliver(this.host.handleResync(HOST_CONNECTION, checked.message.d.lastSeq));
          }
        });
      },
      onMessage: (handler) => this.#toHostClient.add(handler),
      onClose: () => () => undefined,
      close: () => undefined,
    };
  }

  /** Attach to the native server: every accepted socket becomes a peer. */
  async listen(
    driver: LanServerDriver,
  ): Promise<{ readonly port: number; readonly addresses: readonly string[] }> {
    return driver.start((peer) => {
      this.attach(peer);
    });
  }

  attach(peer: LanPeer): void {
    const now = this.#scheduler.now();
    const state: PeerState = {
      peer,
      messages: new TokenBucket(RATE_LIMITS.messages.capacity, RATE_LIMITS.messages.refillPerSecond, now),
      actions: new TokenBucket(RATE_LIMITS.actions.capacity, RATE_LIMITS.actions.refillPerSecond, now),
      seat: null,
      joined: false,
      resumeToken: null,
    };
    this.#peers.set(peer.id, state);
    peer.onMessage((text) => {
      this.#onFrame(state, text);
    });
    peer.onClose(() => {
      this.#peers.delete(peer.id);
      this.#deliver(this.host.leave(peer.id));
    });
  }

  #onFrame(state: PeerState, text: string): void {
    const now = this.#scheduler.now();
    if (!state.messages.take(now)) {
      this.#sendTo(state, { t: 'error', d: { code: ERROR_CODES.rateLimited, retryable: true } });
      return;
    }
    const decoded = decodeClientFrame(text, LIMITS.lanFrameMaxBytes);
    if (!decoded.ok) {
      this.#sendTo(state, { t: 'error', d: { code: decoded.code, retryable: false } });
      if (decoded.code === ERROR_CODES.tooLarge) state.peer.close(CLOSE_PROTOCOL, decoded.code);
      return;
    }
    const message = decoded.message;
    if (message.t === 'ping') {
      this.#sendTo(state, { t: 'pong', d: message.d });
      return;
    }
    if (state.seat === null && !state.joined) {
      if (message.t !== 'hello') {
        this.#sendTo(state, { t: 'error', d: { code: ERROR_CODES.unexpected, retryable: false } });
        state.peer.close(CLOSE_PROTOCOL, 'hello required');
        return;
      }
      this.#handshake(state, message.d, now);
      return;
    }
    switch (message.t) {
      case 'hello':
        this.#sendTo(state, { t: 'error', d: { code: ERROR_CODES.unexpected, retryable: false } });
        return;
      case 'session.join':
        if (message.d.sessionId !== this.sessionId) {
          this.#sendTo(state, { t: 'error', d: { code: ERROR_CODES.sessionNotFound, retryable: false } });
          return;
        }
        this.#deliver(
          this.host.join({
            connectionId: state.peer.id,
            viewer: state.seat === null ? { kind: 'spectator' } : { kind: 'seat', seat: state.seat },
          }),
        );
        return;
      case 'session.action':
        if (!state.actions.take(now)) {
          this.#sendTo(state, {
            t: 'session.reject',
            d: { actionId: message.d.actionId, code: ERROR_CODES.rateLimited },
          });
          return;
        }
        this.#deliver(this.host.handleAction(state.peer.id, message.d, now));
        return;
      case 'session.resync':
        this.#deliver(this.host.handleResync(state.peer.id, message.d.lastSeq));
        return;
    }
  }

  #handshake(state: PeerState, hello: Hello, now: number): void {
    const address = state.peer.remoteAddress;
    const bucket =
      this.#joinBuckets.get(address) ??
      new TokenBucket(RATE_LIMITS.joins.capacity, RATE_LIMITS.joins.refillPerSecond, now);
    this.#joinBuckets.set(address, bucket);
    if (!bucket.take(now)) {
      this.#reject(state, ERROR_CODES.rateLimited, CLOSE_POLICY);
      return;
    }
    if (hello.protocolVersion !== PROTOCOL_VERSION) {
      this.#reject(state, ERROR_CODES.protocolVersion, CLOSE_PROTOCOL);
      return;
    }
    const resumedSeat = hello.resumeToken === undefined ? undefined : this.#resumable.get(hello.resumeToken);
    const credentialOk =
      resumedSeat !== undefined || hello.joinToken === this.#joinToken || hello.roomCode === this.roomCode;
    if (!credentialOk) {
      this.#reject(state, ERROR_CODES.joinRejected, CLOSE_POLICY);
      return;
    }
    const seat = resumedSeat ?? this.#freeSeat();
    const resumeToken =
      hello.resumeToken !== undefined && resumedSeat !== undefined ? hello.resumeToken : generateToken();
    if (seat !== null) this.#resumable.set(resumeToken, seat);
    state.seat = seat;
    state.joined = true;
    state.resumeToken = resumeToken;
    this.#sendTo(state, {
      t: 'welcome',
      d: {
        peerId: state.peer.id.length >= 8 ? state.peer.id : `peer-${state.peer.id}`.padEnd(8, '0'),
        resumeToken,
        hostName: this.#options.hostName,
        sessionId: this.sessionId,
        gameId: this.host.session.definition.metadata.id,
        seat,
      },
    });
  }

  /** The lowest human seat after the host's that no connected peer holds; null = spectator. */
  #freeSeat(): SeatIndex | null {
    const taken = new Set<SeatIndex>([0]);
    for (const peer of this.#peers.values()) if (peer.seat !== null) taken.add(peer.seat);
    for (const seat of this.#resumable.values()) taken.add(seat);
    const free = this.host.session.players.find(
      (player) => player.kind === 'human' && !taken.has(player.seat),
    );
    return free ? free.seat : null;
  }

  #reject(state: PeerState, code: string, closeCode: number): void {
    this.#sendTo(state, { t: 'error', d: { code, retryable: false } });
    state.peer.close(closeCode, code);
  }

  #sendTo(state: PeerState, message: ServerMessage): void {
    state.peer.send(encodeFrame(message));
  }

  #deliver(deliveries: readonly Delivery[]): void {
    for (const delivery of deliveries) {
      if (delivery.connectionId === HOST_CONNECTION) {
        deliverLater(() => {
          this.#toHostClient.emit(delivery.message);
        });
        continue;
      }
      const state = this.#peers.get(delivery.connectionId);
      if (state) this.#sendTo(state, delivery.message);
    }
  }
}
