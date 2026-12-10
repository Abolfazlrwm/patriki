/**
 * In-memory LAN for tests and development: a server driver and client sockets connected by
 * asynchronous text frames, mirroring what the native bridges provide on real devices.
 */
import { deliverLater } from '../scheduler.js';
import { Listeners } from '../transport.js';
import type { LanPeer, LanServerDriver } from './lan-host.js';
import type { LanSocket } from './lan-client.js';

export class MemoryLanNetwork {
  #onPeer: ((peer: LanPeer) => void) | null = null;
  #nextId = 1;

  readonly driver: LanServerDriver = {
    start: (onPeer) => {
      this.#onPeer = onPeer;
      return Promise.resolve({ port: 47820, addresses: ['127.0.0.1'] });
    },
    stop: () => {
      this.#onPeer = null;
      return Promise.resolve();
    },
  };

  /** Opens a client socket to the host, as a joining device would. */
  connect(remoteAddress = '192.168.1.50'): LanSocket {
    const onPeer = this.#onPeer;
    if (!onPeer) throw new Error('The LAN host is not listening');
    const toServer = new Listeners<string>();
    const toClient = new Listeners<string>();
    const serverClosed = new Listeners<void>();
    const clientClosed = new Listeners<string>();
    let open = true;
    const close = (reason: string) => {
      if (!open) return;
      open = false;
      deliverLater(() => {
        serverClosed.emit();
        clientClosed.emit(reason);
      });
    };
    const peer: LanPeer = {
      id: `memory-peer-${(this.#nextId++).toString().padStart(4, '0')}`,
      remoteAddress,
      send: (text) => {
        if (open) deliverLater(() => toClient.emit(text));
      },
      close: (_code, reason) => {
        close(reason);
      },
      onMessage: (handler) => {
        toServer.add(handler);
      },
      onClose: (handler) => {
        serverClosed.add(handler);
      },
    };
    onPeer(peer);
    return {
      send: (text) => {
        if (open) deliverLater(() => toServer.emit(text));
      },
      close: () => {
        close('client closed');
      },
      onMessage: (handler) => {
        toClient.add(handler);
      },
      onClose: (handler) => {
        clientClosed.add(handler);
      },
    };
  }
}
