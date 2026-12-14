/**
 * LAN joiner side: speaks `{ t, d }` JSON text frames over a socket provided by the platform
 * (a native bridge or a WebSocket), performs the `hello` handshake, and then behaves like any
 * other {@link ClientTransport}. Every received frame is validated before use.
 */
import {
  decodeServerFrame,
  encodeFrame,
  PROTOCOL_VERSION,
  parseLanLobby,
  parseLanReaction,
  type ExpressionId,
  type LanReaction,
  type LanLobby,
  type LanDirection,
  type ClientMessage,
  type Hello,
  type ServerMessage,
} from '@patriki/protocol';
import { Listeners, type ClientTransport } from '../transport.js';
import { systemScheduler } from '../scheduler.js';

/** A connected text socket (WebSocket semantics). */
export interface LanSocket {
  send(text: string): void;
  close(): void;
  onMessage(handler: (text: string) => void): void;
  onClose(handler: (reason: string) => void): void;
}

export interface LanJoinOptions {
  readonly socket: LanSocket;
  readonly profile: Hello['profile'];
  readonly platform: Hello['platform'];
  readonly appVersion: string;
  readonly roomCode?: string;
  readonly joinToken?: string;
  readonly resumeToken?: string;
  readonly onLobby?: (state: LanLobby) => void;
  readonly onReaction?: (event: LanReaction) => void;
}

export interface LanWelcome {
  readonly sessionId: string;
  readonly gameId: string;
  readonly seat: number | null;
  readonly resumeToken: string;
  readonly hostName: string;
}

/** Performs the handshake; resolves with the transport and welcome data, or rejects with the error code. */
export function joinLanSession(options: LanJoinOptions): Promise<{
  transport: ClientTransport;
  welcome: LanWelcome;
  ready: (ready: boolean) => void;
  steer: (dir: LanDirection) => void;
  leave: () => void;
  react: (id: ExpressionId) => void;
}> {
  const messages = new Listeners<ServerMessage>();
  const closed = new Listeners<string>();
  let welcomed = false;
  let closedReason: string | null = null;
  return new Promise((resolve, reject) => {
    const deadline = systemScheduler.setTimeout(() => {
      if (!welcomed) {
        reject(new Error('lan.timeout'));
        options.socket.close();
      }
    }, 6500);
    const transport: ClientTransport = {
      send: (message: ClientMessage) => {
        options.socket.send(encodeFrame(message));
      },
      onMessage: (handler) => messages.add(handler),
      onClose: (handler) => {
        if (closedReason === null) return closed.add(handler);
        const reason = closedReason;
        void Promise.resolve().then(() => handler(reason));
        return () => undefined;
      },
      close: () => {
        options.socket.close();
      },
    };
    options.socket.onMessage((text) => {
      if (welcomed && options.onReaction && text.length < 256) {
        const event = parseLanReaction(text);
        if (event.success) {
          options.onReaction(event.data);
          return;
        }
      }
      if (welcomed && options.onLobby) {
        const lobby = parseLanLobby(text);
        if (lobby.success) {
          options.onLobby(lobby.data);
          return;
        }
      }
      const decoded = decodeServerFrame(text);
      if (!decoded.ok) return;
      const message = decoded.message;
      if (!welcomed) {
        if (message.t === 'welcome') {
          welcomed = true;
          systemScheduler.clearTimeout(deadline);
          const d = message.d;
          resolve({
            transport,
            react: (id) => options.socket.send(JSON.stringify({ t: 'lan.react', id })),
            ready: (ready) => options.socket.send(JSON.stringify({ t: 'lan.ready', ready })),
            steer: (dir) => options.socket.send(JSON.stringify({ t: 'lan.steer', dir })),
            leave: () => options.socket.send(JSON.stringify({ t: 'lan.leave' })),
            welcome: {
              sessionId: d.sessionId,
              gameId: d.gameId,
              seat: d.seat,
              resumeToken: d.resumeToken,
              hostName: d.hostName,
            },
          });
        } else if (message.t === 'error') {
          systemScheduler.clearTimeout(deadline);
          reject(new Error(message.d.code));
          options.socket.close();
        }
        return;
      }
      // Even a modified LAN host cannot turn its result into a verified online result.
      if (message.t === 'session.ended' && message.d.verified) {
        options.socket.close();
        return;
      }
      messages.emit(message);
    });
    options.socket.onClose((reason) => {
      systemScheduler.clearTimeout(deadline);
      if (!welcomed) reject(new Error(`closed: ${reason}`));
      closedReason = reason;
      closed.emit(reason);
    });
    const hello: Hello = {
      protocolVersion: PROTOCOL_VERSION,
      appVersion: options.appVersion,
      platform: options.platform,
      profile: options.profile,
      ...(options.roomCode === undefined ? {} : { roomCode: options.roomCode }),
      ...(options.joinToken === undefined ? {} : { joinToken: options.joinToken }),
      ...(options.resumeToken === undefined ? {} : { resumeToken: options.resumeToken }),
    };
    options.socket.send(encodeFrame({ t: 'hello', d: hello }));
  });
}
