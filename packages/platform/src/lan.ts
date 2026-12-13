/// <reference lib="dom" />
import type { LanPeer, LanSocket } from '@patriki/net';

export interface LanEndpoint {
  address: string;
  port: number;
}
export interface LanInterface {
  address: string;
  name: string;
}
export interface LanBound extends LanEndpoint {
  pin: string;
  advertised: boolean;
  stop(): Promise<void>;
}
export interface NativeLan {
  interfaces(): Promise<LanInterface[]>;
  discover(address: string): Promise<LanEndpoint[]>;
  host(address: string, accept: (peer: LanPeer) => void, lost: () => void): Promise<LanBound>;
  connect(local: string, endpoint: LanEndpoint, pin: string): Promise<LanSocket>;
}
export type LanCommand =
  | { op: 'interfaces' }
  | { op: 'browse'; address: string }
  | { op: 'host'; owner: string; address: string }
  | { op: 'connect'; owner: string; address: string; host: string; port: number; pin: string }
  | { op: 'stop' | 'poll'; owner: string }
  | { op: 'drop'; owner: string; id: string }
  | { op: 'send'; owner: string; id: string; text: string };
export type LanExchange = (command: LanCommand) => Promise<unknown>;
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
export function privateAddress(address: string): boolean {
  const octets = address.split('.');
  if (octets.length !== 4 || octets.some((s) => !/^(0|[1-9]\d{0,2})$/.test(s) || Number(s) > 255))
    return false;
  const [a, b] = octets.map(Number);
  return (
    a === 10 ||
    (a === 172 && b !== undefined && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}
function endpoint(value: unknown): value is LanEndpoint {
  return (
    object(value) &&
    typeof value['address'] === 'string' &&
    privateAddress(value['address']) &&
    typeof value['port'] === 'number' &&
    Number.isInteger(value['port']) &&
    value['port'] >= 1024 &&
    value['port'] <= 65535
  );
}
export function manualPairing(value: string): { pin: string; code: string } | null {
  const match = /^([a-f0-9]{16})-([ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6})$/i.exec(value.trim());
  return match?.[1] && match[2] ? { pin: match[1].toLowerCase(), code: match[2].toUpperCase() } : null;
}
export interface LanInvitation extends LanEndpoint {
  pin: string;
  token: string;
}
/** In-app data, not OS navigation. No username, password, hostname, arbitrary path or public address. */
export function invitationText(invite: LanInvitation) {
  return `patriki-lan:v1/${invite.address}/${invite.port}/${invite.pin}/${invite.token}`;
}
export function parseInvitation(text: string): LanInvitation | null {
  const match =
    /^patriki-lan:v1\/([0-9.]{7,15})\/([1-9]\d{3,4})\/([a-f0-9]{64})\/([A-Za-z0-9_-]{22,64})$/.exec(text);
  if (!match) return null;
  const [, address, port, pin, token] = match;
  const host = { address, port: Number(port) };
  return endpoint(host) && pin && token ? { ...host, pin, token } : null;
}

/** Process-local relay. No listeners in a remote WebView, no storage, no navigator.onLine gate. */
export function createNativeLan(exchange: LanExchange): NativeLan {
  type Wire = {
    socket: LanSocket;
    peer: LanPeer;
    receive: (text: string) => void;
    closed: (reason?: string) => void;
  };
  function relay(owner: string, accept: ((peer: LanPeer) => void) | null, lost: () => void) {
    const peers = new Map<string, Wire>();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopping: Promise<void> | undefined;
    const stop = () => {
      if (stopping) return stopping;
      stopped = true;
      clearTimeout(timer);
      stopping = exchange({ op: 'stop', owner }).then(
        () => undefined,
        () => undefined,
      );
      for (const wire of peers.values()) wire.closed();
      peers.clear();
      return stopping;
    };
    function bind(id: string, address: string) {
      const previous = peers.get(id);
      if (previous) return previous;
      let message: ((text: string) => void) | undefined;
      let ended = false;
      const endings = new Set<(reason: string) => void>();
      let tail = Promise.resolve();
      let pending = 0;
      const closed = (reason = 'lan.closed') => {
        if (ended) return;
        ended = true;
        for (const callback of endings) callback(reason);
        endings.clear();
      };
      const drop = () => {
        void exchange({ op: 'drop', owner, id }).catch(() => undefined);
        closed();
      };
      const send = (text: string) => {
        if (stopped || ended) return;
        if (pending >= 32) {
          drop();
          return;
        }
        pending++;
        tail = tail
          .then(async () => {
            await exchange({ op: 'send', owner, id, text });
          })
          .catch(drop)
          .finally(() => {
            pending--;
          });
      };
      const onMessage = (fn: (text: string) => void) => {
        message = fn;
      };
      const onClose = (fn: (reason: string) => void) => {
        if (ended) fn('lan.closed');
        else endings.add(fn);
      };
      const peer: LanPeer = {
        id,
        remoteAddress: address,
        send,
        onMessage,
        onClose: (fn) => onClose(fn),
        close: () => {
          void tail.then(drop);
        },
      };
      const socket: LanSocket = {
        send,
        onMessage,
        onClose,
        close: () => {
          void tail.then(stop);
        },
      };
      const wire = { peer, socket, receive: (text: string) => message?.(text), closed };
      peers.set(id, wire);
      return wire;
    }
    async function poll() {
      if (stopped) return;
      try {
        const result = await exchange({ op: 'poll', owner });
        if (stopped) return;
        if (!object(result) || !Array.isArray(result['events']) || result['stopped'] !== false)
          throw new Error('lan.closed');
        for (const event of result['events']) {
          if (!object(event) || typeof event['id'] !== 'string') throw new Error('lan.frame');
          const id = event['id'];
          if (event['kind'] === 'open' && typeof event['address'] === 'string') {
            const wire = bind(id, event['address']);
            accept?.(wire.peer);
          } else if (event['kind'] === 'text' && typeof event['text'] === 'string')
            peers.get(id)?.receive(event['text']);
          else if (event['kind'] === 'close') {
            peers.get(id)?.closed(event['ended'] === true ? 'lan.ended' : 'lan.closed');
            peers.delete(id);
            if (!accept) {
              await stop();
              lost();
              return;
            }
          }
        }
      } catch {
        if (!stopped) {
          await stop();
          lost();
        }
        return;
      }
      if (!stopped) timer = setTimeout(() => void poll(), 24);
    }
    return {
      bind,
      stop,
      start: () => {
        timer = setTimeout(() => void poll(), 0);
      },
    };
  }
  return {
    interfaces: async () => {
      const result = await exchange({ op: 'interfaces' });
      if (!Array.isArray(result)) throw new Error('lan.interface');
      return result.filter(
        (i: unknown): i is LanInterface =>
          object(i) &&
          typeof i['name'] === 'string' &&
          typeof i['address'] === 'string' &&
          privateAddress(i['address']),
      );
    },
    discover: async (address) => {
      const result = await exchange({ op: 'browse', address });
      if (!Array.isArray(result)) throw new Error('lan.discovery');
      return result.filter(endpoint);
    },
    host: async (address, accept, lost) => {
      const owner = crypto.randomUUID();
      const link = relay(owner, accept, lost);
      try {
        const result = await exchange({ op: 'host', owner, address });
        if (
          !object(result) ||
          !endpoint(result) ||
          typeof result['pin'] !== 'string' ||
          !/^[a-f0-9]{64}$/.test(result['pin'])
        )
          throw new Error('lan.identity');
        link.start();
        return {
          address: result.address,
          port: result.port,
          pin: result['pin'],
          advertised: result['advertised'] === true,
          stop: link.stop,
        };
      } catch (error) {
        await link.stop();
        throw error;
      }
    },
    connect: async (address, destination, pin) => {
      const owner = crypto.randomUUID();
      const link = relay(owner, null, () => undefined);
      try {
        const result = await exchange({
          op: 'connect',
          owner,
          address,
          host: destination.address,
          port: destination.port,
          pin,
        });
        if (!object(result) || typeof result['id'] !== 'string') throw new Error('lan.connect');
        const socket = link.bind(result['id'], destination.address).socket;
        link.start();
        return socket;
      } catch (error) {
        await link.stop();
        throw error;
      }
    },
  };
}
