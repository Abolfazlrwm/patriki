import { randomId, type AnyGameDefinition } from '@patriki/game-sdk';
import {
  joinLanSession,
  LanHostAuthority,
  SessionClient,
  type LanSocket,
  type SessionClientState,
} from '@patriki/net';
import { invitationText, type NativeLan, type LanBound, type LanEndpoint } from '@patriki/platform';
import {
  TIMING,
  displayNameSchema,
  actionPayloadSchema,
  type LanDirection,
  type LanLobby,
  type LanReaction,
  type ExpressionId,
  type Hello,
} from '@patriki/protocol';
import { gameModules } from '../games/registry.generated';

export const networkGames = gameModules.filter(
  (game) => game.metadata.modes.lan && game.metadata.players.max >= 2,
);
async function gameById(id: string) {
  const game = networkGames.find((g) => g.metadata.id === id);
  if (!game) throw new Error('lan.game');
  return game.loadEngine();
}
function waitingRoom(definition: AnyGameDefinition, name: string) {
  return new LanHostAuthority({
    definition,
    hostName: name,
    lobby: true,
    players: Array.from({ length: definition.metadata.players.max }, (_, seat) => ({
      seat,
      ref: `lan-seat-${seat}`,
      displayName: name,
      kind: 'human' as const,
    })),
  });
}
type Guest = Awaited<ReturnType<typeof joinLanSession>>;
interface JoinTarget {
  local: string;
  endpoint: LanEndpoint;
  pin: string;
  credential: { roomCode: string } | { joinToken: string };
  name: string;
}
interface Share extends LanEndpoint {
  code: string;
  uri: string;
  expires: number;
  advertised: boolean;
}
export interface RoomView {
  role: 'none' | 'host' | 'guest';
  connection: 'idle' | 'connecting' | 'connected' | 'recovering' | 'closed';
  lobby: LanLobby | null;
  game: SessionClientState<unknown> | null;
  share: Share | null;
  seat: number | null;
  issue: string | null;
}
const empty: RoomView = {
  role: 'none',
  connection: 'idle',
  lobby: null,
  game: null,
  share: null,
  seat: null,
  issue: null,
};
export const errorCode = (err: unknown) => {
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  return [
    'lan.permission',
    'lan.pin',
    'lan.interface',
    'lan.notReady',
    'lan.endpoint',
    'lan.game',
    'lan.busy',
    'join.rejected',
    'lan.timeout',
    'lan.discovery',
  ].includes(message)
    ? message
    : 'lan.connect';
};

/** Lifetime is one screen. Invitation/lease secrets never enter storage, the router, analytics or the online client. */
export class LanRoom {
  #state: RoomView = empty;
  #listeners = new Set<() => void>();
  #epoch = 0;
  #authority: ReturnType<typeof waitingRoom> | null = null;
  #bound: LanBound | null = null;
  #client: SessionClient<unknown> | null = null;
  #guest: Guest | null = null;
  #socket: LanSocket | null = null;
  #target: JoinTarget | null = null;
  #resume: string | null = null;
  #until = 0;
  #attempt = 0;
  #retry: ReturnType<typeof setTimeout> | undefined;
  #reactionListeners = new Set<(event: LanReaction) => void>();
  #lastReaction = 0;
  observeReactions = (fn: (event: LanReaction) => void) => {
    this.#reactionListeners.add(fn);
    return () => {
      this.#reactionListeners.delete(fn);
    };
  };
  #reacted(event: LanReaction) {
    if (
      event.serial <= this.#lastReaction ||
      this.#state.lobby?.phase !== 'playing' ||
      !this.#state.lobby.members.some((m) => m.seat === event.seat && m.connected)
    )
      return;
    this.#lastReaction = event.serial;
    for (const observer of this.#reactionListeners) observer(event);
  }
  react(id: ExpressionId) {
    if (this.#state.connection !== 'connected') return;
    if (this.#authority) this.#authority.react(id);
    else this.#guest?.react(id);
  }
  constructor(
    private readonly native: NativeLan,
    private readonly platform: Hello['platform'],
    private readonly version: string,
  ) {}
  snapshot = () => this.#state;
  subscribe = (fn: () => void) => {
    this.#listeners.add(fn);
    return () => {
      this.#listeners.delete(fn);
    };
  };
  #set(change: Partial<RoomView>) {
    this.#state = { ...this.#state, ...change };
    for (const fn of this.#listeners) fn();
  }
  async shutdown(reason?: string) {
    ++this.#epoch;
    this.#lastReaction = 0;
    clearTimeout(this.#retry);
    this.#until = 0;
    const authority = this.#authority,
      bound = this.#bound,
      client = this.#client,
      socket = this.#socket;
    this.#authority = null;
    this.#bound = null;
    this.#guest = null;
    this.#client = null;
    this.#socket = null;
    this.#target = null;
    this.#resume = null;
    authority?.close();
    client?.close();
    socket?.close();
    this.#set({ ...empty, connection: reason ? 'closed' : 'idle', issue: reason ?? null });
    await bound?.stop();
  }
  async leave() {
    this.#guest?.leave();
    await this.shutdown();
  }
  async create(local: string, id: string, name: string) {
    await this.shutdown();
    const epoch = this.#epoch;
    this.#set({ role: 'host', connection: 'connecting' });
    try {
      const def = await gameById(id);
      if (epoch !== this.#epoch) return;
      const host = waitingRoom(def, displayNameSchema.parse(name));
      this.#authority = host;
      host.subscribeReactions((event) => {
        if (epoch === this.#epoch) this.#reacted(event);
      });
      host.subscribeLobby((lobby) => {
        if (epoch !== this.#epoch) return;
        if (lobby.phase === 'closed') {
          void this.shutdown('lan.ended');
          return;
        }
        this.#set({ lobby });
      });
      const bound = await this.native.host(
        local,
        (p) => host.attach(p),
        () => {
          if (epoch === this.#epoch) void this.shutdown('lan.ended');
        },
      );
      if (epoch !== this.#epoch) {
        await bound.stop();
        return;
      }
      this.#bound = bound;
      this.#set({ connection: 'connected', seat: 0, lobby: host.lobbyState });
      this.#share();
    } catch (err) {
      if (epoch === this.#epoch) await this.shutdown(errorCode(err));
    }
  }
  #share() {
    const b = this.#bound,
      h = this.#authority;
    if (!b || !h) return;
    this.#set({
      share: {
        address: b.address,
        port: b.port,
        advertised: b.advertised,
        code: `${b.pin.slice(0, 16).toUpperCase()}-${h.roomCode}`,
        expires: h.expiresAt,
        uri: invitationText({ address: b.address, port: b.port, pin: b.pin, token: h.joinToken }),
      },
    });
  }
  rotate() {
    if (this.#state.lobby?.phase === 'waiting') {
      this.#authority?.rotateJoinToken();
      this.#share();
    }
  }
  async choose(id: string) {
    const epoch = this.#epoch;
    try {
      const def = await gameById(id);
      if (epoch === this.#epoch) this.#authority?.selectGame(def);
    } catch (err) {
      if (epoch === this.#epoch) this.#set({ issue: errorCode(err) });
    }
  }
  #useClient(client: SessionClient<unknown>) {
    this.#client = client;
    client.subscribe((game) => {
      if (this.#client === client) this.#set({ game, seat: game.yourSeat ?? this.#state.seat });
    });
    client.join();
  }
  start() {
    const host = this.#authority;
    if (!host) return;
    try {
      host.startMatch();
      this.#set({ share: null });
      this.#useClient(new SessionClient(host.connectLocal(), host.sessionId));
    } catch (err) {
      this.#set({ issue: errorCode(err) });
    }
  }
  ready(value: boolean) {
    this.#guest?.ready(value);
  }
  dispatch(action: unknown) {
    if (this.#state.connection !== 'connected') return;
    const checked = actionPayloadSchema.safeParse(action);
    if (checked.success) this.#client?.dispatch(checked.data);
    else this.#set({ issue: 'lan.rejected' });
  }
  steer(dir: LanDirection) {
    if (this.#authority) this.#authority.steer(0, dir);
    else this.#guest?.steer(dir);
  }
  async join(target: JoinTarget) {
    await this.shutdown();
    this.#target = { ...target, name: displayNameSchema.parse(target.name) };
    this.#set({ role: 'guest', connection: 'connecting' });
    await this.#dial(this.#epoch);
  }
  #attachGuest() {
    if (this.#guest && !this.#client && this.#state.lobby?.phase === 'playing')
      this.#useClient(new SessionClient(this.#guest.transport, this.#guest.welcome.sessionId));
  }
  async #dial(epoch: number) {
    const target = this.#target;
    if (!target || epoch !== this.#epoch) return;
    let socket: LanSocket | null = null;
    try {
      socket = await this.native.connect(target.local, target.endpoint, target.pin);
      if (epoch !== this.#epoch) {
        socket.close();
        return;
      }
      this.#socket = socket;
      const joined = await joinLanSession({
        socket,
        profile: { displayName: target.name, localId: randomId() },
        platform: this.platform,
        appVersion: this.version,
        ...(this.#resume ? { resumeToken: this.#resume } : target.credential),
        onReaction: (event) => {
          if (epoch === this.#epoch && this.#socket === socket) this.#reacted(event);
        },
        onLobby: (lobby) => {
          if (epoch !== this.#epoch || this.#socket !== socket) return;
          if (lobby.phase === 'closed') {
            void this.shutdown('lan.ended');
            return;
          }
          this.#set({ lobby });
          this.#attachGuest();
        },
      });
      if (epoch !== this.#epoch) {
        socket.close();
        return;
      }
      this.#guest = joined;
      this.#resume = joined.welcome.resumeToken;
      this.#until = 0;
      this.#attempt = 0;
      this.#set({ seat: joined.welcome.seat, connection: 'connected', issue: null });
      this.#attachGuest();
      joined.transport.onClose((reason) => {
        if (epoch !== this.#epoch || this.#socket !== socket) return;
        const old = this.#client;
        this.#client = null;
        this.#guest = null;
        this.#socket = null;
        old?.close();
        if (reason === 'lan.ended') void this.shutdown('lan.ended');
        else this.#recover(epoch);
      });
    } catch (err) {
      socket?.close();
      if (epoch !== this.#epoch) return;
      if (this.#resume && errorCode(err) !== 'lan.pin') this.#recover(epoch);
      else await this.shutdown(errorCode(err));
    }
  }
  #recover(epoch: number) {
    const now = Date.now();
    this.#until ||= now + TIMING.lanDisconnectGraceMs;
    if (now >= this.#until) {
      void this.shutdown('lan.ended');
      return;
    }
    this.#set({ connection: 'recovering', issue: null });
    clearTimeout(this.#retry);
    this.#retry = setTimeout(
      () => void this.#dial(epoch),
      Math.min(5000, 500 * 2 ** Math.min(4, this.#attempt++)),
    );
  }
}
