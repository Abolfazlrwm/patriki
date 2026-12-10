import { EventEmitter } from 'node:events';
import { Injectable } from '@nestjs/common';

/** Notify the gateway after a revocation commits; Socket.IO forwards room disconnects to peers. */
@Injectable()
export class SessionEvents {
  private readonly events = new EventEmitter();
  revoked(room: string): void {
    this.events.emit('revoke', room);
  }
  listen(callback: (room: string) => void): () => void {
    this.events.on('revoke', callback);
    return () => {
      this.events.off('revoke', callback);
    };
  }
}
