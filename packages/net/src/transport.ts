import type { ClientMessage, ServerMessage } from '@patriki/protocol';

export type Unsubscribe = () => void;

/** Client side of a connection to an authority. Implementations validate everything they receive. */
export interface ClientTransport {
  send(message: ClientMessage): void;
  onMessage(handler: (message: ServerMessage) => void): Unsubscribe;
  onClose(handler: (reason: string) => void): Unsubscribe;
  close(): void;
}

/** Small typed event emitter used by transports. */
export class Listeners<T> {
  readonly #handlers = new Set<(value: T) => void>();

  add(handler: (value: T) => void): Unsubscribe {
    this.#handlers.add(handler);
    return () => this.#handlers.delete(handler);
  }

  emit(value: T): void {
    for (const handler of [...this.#handlers]) handler(value);
  }

  clear(): void {
    this.#handlers.clear();
  }
}
