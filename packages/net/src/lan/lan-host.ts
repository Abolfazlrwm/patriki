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
  displayNameSchema,
  parseLanControl,
  isExpression,
  type LanReaction,
  type ExpressionId,
  TIMING,
  type LanDirection,
  type LanLobby,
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
  /** A native room must fill/ready its roster and be started by its local host. */
  readonly lobby?: boolean;
  readonly invitationLifetimeMs?: number;
}

interface PeerState {
  readonly peer: LanPeer;
  readonly messages: TokenBucket;
  readonly actions: TokenBucket;
  seat: SeatIndex | null;
  joined: boolean;
  resumeToken: string | null;
}

interface Lease {
  seat: number;
  name: string;
  ready: boolean;
  peer: string | null;
  until: number;
  timer?: unknown;
}

const HOST_CONNECTION = 'lan-host-local';
const CLOSE_POLICY = 4008;
const CLOSE_PROTOCOL = 4002;

export class LanHostAuthority<C, S, A, V, E extends GameEvent> {
  #host: SessionHost<C, S, A, V, E>;
  #definition: GameDefinition<C, S, A, V, E>;
  #phase: LanLobby['phase'];
  #code: string;
  #expires: number;
  #clock: unknown = null;
  #directions = new Map<number, LanDirection>();
  #onLobby = new Listeners<LanLobby>();
  #reactions = new Listeners<LanReaction>();
  #reactionBudgets = new Map<number, TokenBucket>();
  #reactionSerial = 0;
  subscribeReactions(listener: (event: LanReaction) => void) {
    return this.#reactions.add(listener);
  }
  react(id: ExpressionId) {
    this.#broadcastReaction(0, id);
  }
  #broadcastReaction(seat: number, id: ExpressionId) {
    if (!this.#options.lobby || this.#phase !== 'playing' || !isExpression(id)) return;
    const now = this.#scheduler.now();
    const budget = this.#reactionBudgets.get(seat) ?? new TokenBucket(3, 0.5, now);
    this.#reactionBudgets.set(seat, budget);
    if (!budget.take(now)) return;
    const event: LanReaction = { t: 'lan.reaction', seat, id, serial: ++this.#reactionSerial };
    this.#reactions.emit(event);
    const text = JSON.stringify(event);
    for (const peer of this.#peers.values()) {
      if (peer.joined && peer.resumeToken && this.#resumable.get(peer.resumeToken)?.peer === peer.peer.id)
        peer.peer.send(text);
    }
  }
  #globalJoins: TokenBucket;
  get host() {
    return this.#host;
  }
  get roomCode() {
    return this.#code;
  }
  get expiresAt() {
    return this.#expires;
  }
  #joinToken: string;
  readonly #options: LanHostOptions<C, S, A, V, E>;
  readonly #scheduler: Scheduler;
  readonly #peers = new Map<string, PeerState>();
  readonly #resumable = new Map<string, Lease>();
  readonly #joinBuckets = new Map<string, { bucket: TokenBucket; at: number }>();
  readonly #toHostClient = new Listeners<ServerMessage>();

  constructor(options: LanHostOptions<C, S, A, V, E>) {
    this.#options = options;
    this.#scheduler = options.scheduler ?? systemScheduler;
    this.#definition = options.definition;
    this.#phase = options.lobby ? 'waiting' : 'playing';
    if (
      options.lobby &&
      (!options.definition.metadata.modes.lan || !displayNameSchema.safeParse(options.hostName).success)
    )
      throw new Error('lan.game');
    this.#globalJoins = new TokenBucket(32, 0.5, this.#scheduler.now());
    const session = createSession({
      id: options.sessionId ?? randomId(),
      definition: options.definition,
      config: options.config ?? options.definition.config.defaults,
      players: options.players,
      seed: options.seed ?? randomSeed(),
      now: this.#scheduler.now(),
    });
    this.#host = new SessionHost(session, { mode: 'lan', verified: false });
    this.#code = generateRoomCode();
    this.#expires = this.#scheduler.now() + (options.invitationLifetimeMs ?? 600_000);
    this.#joinToken = generateToken();
  }

  get sessionId(): string {
    return this.host.session.id;
  }

  /** Embedded in the QR invitation together with the host addresses and port. */
  get joinToken(): string {
    return this.#joinToken;
  }

  /** Rotate both admission credentials. Active seat credentials are independent. */
  rotateJoinToken(): string {
    this.#expires = this.#scheduler.now() + (this.#options.invitationLifetimeMs ?? 600_000);
    this.#code = generateRoomCode();
    this.#joinToken = generateToken();
    return this.#joinToken;
  }

  get lobbyState(): LanLobby {
    return {
      t: 'lan.lobby',
      gameId: this.#definition.metadata.id,
      phase: this.#phase,
      min: Math.max(2, this.#definition.metadata.players.min),
      max: this.#definition.metadata.players.max,
      members: [
        { seat: 0, name: this.#options.hostName, ready: true, connected: true },
        ...Array.from(this.#resumable.values(), (l) => ({
          seat: l.seat,
          name: l.name,
          ready: l.ready,
          connected: l.peer !== null,
        })).sort((a, b) => a.seat - b.seat),
      ],
    };
  }
  subscribeLobby(fn: (lobby: LanLobby) => void) {
    return this.#onLobby.add(fn);
  }
  #notify() {
    if (!this.#options.lobby) return;
    const lobby = this.lobbyState;
    this.#onLobby.emit(lobby);
    const frame = JSON.stringify(lobby);
    for (const peer of this.#peers.values()) if (peer.joined) peer.peer.send(frame);
  }
  selectGame(definition: GameDefinition<C, S, A, V, E>): void {
    if (
      this.#phase !== 'waiting' ||
      !definition.metadata.modes.lan ||
      definition.metadata.players.max < this.#resumable.size + 1
    )
      throw new Error('lan.game');
    this.#definition = definition;
    for (const lease of this.#resumable.values()) lease.ready = false;
    this.#notify();
  }
  startMatch(): void {
    const lobby = this.lobbyState;
    if (
      this.#phase !== 'waiting' ||
      lobby.members.length < lobby.min ||
      lobby.members.length > lobby.max ||
      lobby.members.some((m) => !m.connected || !m.ready)
    )
      throw new Error('lan.notReady');
    const leases = [...this.#resumable.values()].sort((a, b) => a.seat - b.seat);
    const players: GamePlayer[] = lobby.members.map((member, seat) => ({
      seat,
      ref: `lan-seat-${seat}`,
      kind: 'human',
      displayName: member.name,
    }));
    const session = createSession({
      id: this.sessionId,
      definition: this.#definition,
      players,
      config: this.#definition.config.defaults,
      seed: randomSeed(),
      now: this.#scheduler.now(),
    });
    // Compact lobby vacancies before the first snapshot; seats are immutable after this point.
    leases.forEach((lease, i) => {
      lease.seat = i + 1;
      const peer = lease.peer && this.#peers.get(lease.peer);
      if (peer) peer.seat = lease.seat;
    });
    this.#host = new SessionHost(session, { mode: 'lan', verified: false });
    this.#phase = 'playing';
    this.#notify();
    if (this.#arcade) this.#scheduleTick(700);
  }
  get #arcade() {
    return this.#definition.metadata.id === 'snake' || this.#definition.metadata.id === 'tron';
  }
  #turn(seat: number, dir: LanDirection) {
    return this.#definition.metadata.id === 'snake' ? { snake: seat, dir } : { cycle: seat, dir };
  }
  steer(seat: number, dir: LanDirection): void {
    if (!this.#arcade || this.#phase !== 'playing') return;
    const parsed = this.#definition.actionSchema['~standard'].validate({
      type: 'tick',
      turns: [this.#turn(seat, dir)],
    });
    if (
      'then' in parsed ||
      parsed.issues ||
      !this.#definition.rules.validate(this.host.session.state, parsed.value, seat, {
        now: this.#scheduler.now(),
      }).ok
    )
      return;
    this.#directions.set(seat, dir);
  }
  #scheduleTick(delay: number) {
    this.#clock = this.#scheduler.setTimeout(() => {
      if (this.#phase !== 'playing' || this.host.session.status !== 'active') return;
      if (this.#allPresent() && this.host.members.length === this.host.session.players.length) {
        const turns = Array.from(this.#directions, ([seat, dir]) => this.#turn(seat, dir));
        this.#directions.clear();
        this.#deliver(
          this.host.submitForSeat(
            0,
            {
              sessionId: this.sessionId,
              actionId: randomId(),
              baseSeq: this.host.session.seq,
              action: { type: 'tick', turns },
            },
            this.#scheduler.now(),
          ),
        );
      }
      const view = this.host.session.viewFor({ kind: 'seat', seat: 0 });
      const ms =
        typeof view === 'object' && view && 'tickMs' in view && typeof view.tickMs === 'number'
          ? view.tickMs
          : 140;
      this.#scheduleTick(Math.max(60, Math.min(500, ms)));
    }, delay);
  }
  #allPresent() {
    return !this.#options.lobby || [...this.#resumable.values()].every((l) => l.peer !== null);
  }
  close(): void {
    if (this.#phase === 'closed') return;
    this.#phase = 'closed';
    if (this.#clock !== null) this.#scheduler.clearTimeout(this.#clock);
    for (const lease of this.#resumable.values())
      if (lease.timer !== undefined) this.#scheduler.clearTimeout(lease.timer);
    this.#notify();
    for (const peer of this.#peers.values()) peer.peer.close(1000, 'lan.closed');
    this.#resumable.clear();
    this.#directions.clear();
    this.#onLobby.clear();
    this.#reactions.clear();
    this.#reactionBudgets.clear();
  }
  #action(id: string, d: string, envelope: Parameters<SessionHost<C, S, A, V, E>['handleAction']>[1]) {
    if (
      this.#phase !== 'playing' ||
      !this.#allPresent() ||
      (this.#arcade && envelope.action.type !== 'core.resign')
    ) {
      this.#deliver([
        {
          connectionId: id,
          message: { t: 'session.reject', d: { actionId: d, code: 'lan.unavailableMove' } },
        },
      ]);
      return;
    }
    if (envelope.baseSeq !== this.host.session.seq) {
      const member = this.host.memberOf(id);
      const actor = member?.viewer.kind === 'seat' ? member.viewer.seat : -1;
      const previous = this.host.session.actionLog
        .slice(-LIMITS.idempotencyWindow)
        .find((a) => a.actionId === d && a.seat === actor);
      this.#deliver([
        {
          connectionId: id,
          message: previous
            ? { t: 'session.ack', d: { actionId: d, seq: previous.seq } }
            : { t: 'session.reject', d: { actionId: d, code: 'lan.stale' } },
        },
      ]);
      return;
    }
    this.#deliver(this.host.handleAction(id, envelope, this.#scheduler.now()));
  }

  /** The host player's own connection (seat 0), without a network hop. */
  connectLocal(): ClientTransport {
    return {
      send: (message) => {
        deliverLater(() => {
          const checked = decodeClientFrame(encodeFrame(message));
          if (!checked.ok) return;
          if (this.#phase !== 'playing') return;
          if (checked.message.t === 'session.join') {
            this.#deliver(
              this.host.join({ connectionId: HOST_CONNECTION, viewer: { kind: 'seat', seat: 0 } }),
            );
          } else if (checked.message.t === 'session.action') {
            this.#action(HOST_CONNECTION, checked.message.d.actionId, checked.message.d);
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
    if (this.#phase === 'closed' || this.#peers.size >= 12) {
      deliverLater(() => peer.close(CLOSE_POLICY, 'lan.full'));
      return;
    }
    const deadline = this.#scheduler.setTimeout(() => {
      if (!state.joined) peer.close(CLOSE_POLICY, 'lan.timeout');
    }, 5000);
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
      this.#scheduler.clearTimeout(deadline);
      this.#peers.delete(peer.id);
      this.#deliver(this.host.leave(peer.id));
      const token = state.resumeToken;
      const lease = token && this.#resumable.get(token);
      if (token && lease && lease.peer === peer.id && this.#phase !== 'closed') {
        lease.peer = null;
        lease.ready = false;
        const grace = this.#options.reconnectGraceMs ?? TIMING.lanDisconnectGraceMs;
        lease.until = this.#scheduler.now() + grace;
        lease.timer = this.#scheduler.setTimeout(() => {
          if (lease.peer !== null) return;
          if (this.#phase === 'playing' && this.host.session.status === 'active') this.close();
          else {
            this.#resumable.delete(token);
            this.#notify();
          }
        }, grace);
        this.#directions.delete(lease.seat);
        this.#notify();
      }
    });
  }

  #onFrame(state: PeerState, text: string): void {
    const now = this.#scheduler.now();
    if (!state.messages.take(now)) {
      this.#sendTo(state, { t: 'error', d: { code: ERROR_CODES.rateLimited, retryable: true } });
      return;
    }
    if (this.#phase === 'closed') return;
    const control = parseLanControl(text);
    if (control.success) {
      const lease = state.resumeToken && this.#resumable.get(state.resumeToken);
      if (!lease || lease.peer !== state.peer.id) {
        this.#reject(state, ERROR_CODES.notMember, CLOSE_POLICY);
        return;
      }
      if (control.data.t === 'lan.react') {
        this.#broadcastReaction(lease.seat, control.data.id);
      } else if (control.data.t === 'lan.leave') {
        if (this.#phase === 'playing' && this.host.session.status === 'active') this.close();
        else {
          if (state.resumeToken) this.#resumable.delete(state.resumeToken);
          state.peer.close(1000, 'lan.left');
          this.#notify();
        }
      } else if (control.data.t === 'lan.ready' && this.#phase === 'waiting') {
        lease.ready = control.data.ready;
        this.#notify();
      } else if (control.data.t === 'lan.steer' && state.actions.take(now))
        this.steer(lease.seat, control.data.dir);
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
    if (this.#phase !== 'playing') {
      this.#sendTo(state, { t: 'error', d: { code: 'lan.waiting', retryable: true } });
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
        this.#action(state.peer.id, message.d.actionId, message.d);
        return;
      case 'session.resync':
        if (message.d.sessionId !== this.sessionId) {
          this.#sendTo(state, { t: 'error', d: { code: ERROR_CODES.sessionNotFound, retryable: false } });
          return;
        }
        this.#deliver(this.host.handleResync(state.peer.id, message.d.lastSeq));
        return;
    }
  }

  #handshake(state: PeerState, hello: Hello, now: number): void {
    const address = state.peer.remoteAddress;
    for (const [key, entry] of this.#joinBuckets) if (now - entry.at > 120000) this.#joinBuckets.delete(key);
    const entry = this.#joinBuckets.get(address) ?? {
      bucket: new TokenBucket(RATE_LIMITS.joins.capacity, RATE_LIMITS.joins.refillPerSecond, now),
      at: now,
    };
    if (
      (!this.#joinBuckets.has(address) && this.#joinBuckets.size >= 64) ||
      !this.#globalJoins.take(now) ||
      !entry.bucket.take(now)
    ) {
      this.#reject(state, ERROR_CODES.rateLimited, CLOSE_POLICY);
      return;
    }
    entry.at = now;
    this.#joinBuckets.set(address, entry);
    if (hello.protocolVersion !== PROTOCOL_VERSION) {
      this.#reject(state, ERROR_CODES.protocolVersion, CLOSE_PROTOCOL);
      return;
    }
    const prior = hello.resumeToken ? this.#resumable.get(hello.resumeToken) : undefined;
    if (hello.resumeToken !== undefined) {
      if (!prior || prior.peer !== null || now >= prior.until) {
        this.#reject(state, ERROR_CODES.joinRejected, CLOSE_POLICY);
        return;
      }
    } else if (
      (this.#options.lobby && this.#phase !== 'waiting') ||
      now >= this.#expires ||
      (hello.joinToken !== this.#joinToken && hello.roomCode !== this.#code)
    ) {
      this.#reject(state, ERROR_CODES.joinRejected, CLOSE_POLICY);
      return;
    }
    const seat = prior?.seat ?? this.#freeSeat();
    if (seat === null) {
      this.#reject(state, ERROR_CODES.joinRejected, CLOSE_POLICY);
      return;
    }
    const resumeToken = prior && hello.resumeToken ? hello.resumeToken : generateToken();
    if (prior?.timer !== undefined) this.#scheduler.clearTimeout(prior.timer);
    const lease = prior ?? { name: hello.profile.displayName, seat, ready: false, peer: null, until: 0 };
    lease.peer = state.peer.id;
    lease.until = 0;
    this.#resumable.set(resumeToken, lease);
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
        gameId: this.#definition.metadata.id,
        seat,
      },
    });
    this.#notify();
  }

  /** Reserved disconnected seats are never sold to another connection. No implicit spectators. */
  #freeSeat(): SeatIndex | null {
    const held = new Set(Array.from(this.#resumable.values(), (lease) => lease.seat));
    for (let seat = 1; seat < this.#definition.metadata.players.max; seat++) {
      if (!held.has(seat) && (this.#options.lobby || this.host.session.players[seat]?.kind === 'human'))
        return seat;
    }
    return null;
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
