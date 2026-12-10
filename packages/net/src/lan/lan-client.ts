/**
 * LAN joiner side: speaks `{ t, d }` JSON text frames over a socket provided by the platform
 * (a native bridge or a WebSocket), performs the `hello` handshake, and then behaves like any
 * other {@link ClientTransport}. Every received frame is validated before use.
 */
import {
  decodeServerFrame,
  encodeFrame,
  PROTOCOL_VERSION,
  type ClientMessage,
  type Hello,
  type ServerMessage,
} from '@patriki/protocol';
import { Listeners, type ClientTransport } from '../transport.js';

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
}

export interface LanWelcome {
  readonly sessionId: string;
  readonly gameId: string;
  readonly seat: number | null;
  readonly resumeToken: string;
  readonly hostName: string;
}

/** Performs the handshake; resolves with the transport and welcome data, or rejects with the error code. */
export function joinLanSession(
  options: LanJoinOptions,
): Promise<{ transport: ClientTransport; welcome: LanWelcome }> {
  const messages = new Listeners<ServerMessage>();
  const closed = new Listeners<string>();
  let welcomed = false;
  return new Promise((resolve, reject) => {
    const transport: ClientTransport = {
      send: (message: ClientMessage) => {
        options.socket.send(encodeFrame(message));
      },
      onMessage: (handler) => messages.add(handler),
      onClose: (handler) => closed.add(handler),
      close: () => {
        options.socket.close();
      },
    };
    options.socket.onMessage((text) => {
      const decoded = decodeServerFrame(text);
      if (!decoded.ok) return;
      const message = decoded.message;
      if (!welcomed) {
        if (message.t === 'welcome') {
          welcomed = true;
          const d = message.d;
          resolve({
            transport,
            welcome: {
              sessionId: d.sessionId,
              gameId: d.gameId,
              seat: d.seat,
              resumeToken: d.resumeToken,
              hostName: d.hostName,
            },
          });
        } else if (message.t === 'error') {
          reject(new Error(message.d.code));
        }
        return;
      }
      messages.emit(message);
    });
    options.socket.onClose((reason) => {
      if (!welcomed) reject(new Error(`closed: ${reason}`));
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
