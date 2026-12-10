import { Listeners, SessionClient, type ClientTransport, type SessionClientState } from '@patriki/net';
import type { ServerMessage } from '@patriki/protocol';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'expired' | 'failed';

/**
 * A protocol transport over one Socket.IO connection. Closing it only detaches its listeners: the
 * socket outlives a SessionClient, which is replaced after each reconnect to resynchronize.
 */
function socketTransport(socket: Socket): ClientTransport {
  const messages = new Listeners<ServerMessage>();
  const closed = new Listeners<string>();
  const onMessage = (message: ServerMessage) => messages.emit(message);
  const onDisconnect = (reason: string) => closed.emit(reason);
  socket.on('message', onMessage);
  socket.on('disconnect', onDisconnect);
  return {
    send: (message) => {
      socket.emit('message', message);
    },
    onMessage: (handler) => messages.add(handler),
    onClose: (handler) => closed.add(handler),
    close: () => {
      socket.off('message', onMessage);
      socket.off('disconnect', onDisconnect);
      messages.clear();
      closed.clear();
    },
  };
}

/**
 * Joins an authoritative online session. The server decides every move; this hook only shows its
 * views. After a dropped connection Socket.IO reconnects and the session is joined again, which
 * returns a fresh snapshot (the server keeps the game).
 */
export function useOnlineSession(token: string, sessionId: string) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [state, setState] = useState<SessionClientState<unknown> | null>(null);
  const clientRef = useRef<SessionClient<unknown> | null>(null);

  useEffect(() => {
    const socket = io('/play', {
      path: '/socket.io',
      transports: ['websocket'],
      auth: { token },
      reconnectionAttempts: 20,
      reconnectionDelayMax: 5000,
    });
    let client: SessionClient<unknown> | null = null;
    let unsubscribe: (() => void) | null = null;
    const attach = () => {
      unsubscribe?.();
      client?.close();
      client = new SessionClient<unknown>(socketTransport(socket), sessionId);
      clientRef.current = client;
      unsubscribe = client.subscribe(setState);
      client.join();
    };
    socket.on('connect', () => {
      setStatus('connected');
      attach();
    });
    socket.on('disconnect', () => setStatus('reconnecting'));
    socket.on('connect_error', (error: Error & { data?: { code?: string } }) => {
      const code = error.data?.code ?? '';
      if (code.startsWith('auth.')) {
        setStatus('expired');
        socket.close();
      } else setStatus('reconnecting');
    });
    socket.io.on('reconnect_failed', () => setStatus('failed'));
    return () => {
      unsubscribe?.();
      client?.close();
      clientRef.current = null;
      socket.close();
    };
  }, [token, sessionId]);

  const dispatch = useCallback((action: { readonly type: string } & Readonly<Record<string, unknown>>) => {
    clientRef.current?.dispatch(action);
  }, []);
  return { status, state, dispatch };
}
