/**
 * The authority core shared by all three modes (ADR-0003): the online server, a LAN host and the
 * offline device each wrap one SessionHost around a game-sdk session. It maps connections to
 * seats, takes the acting seat from the membership (never from a message), and produces the
 * messages to deliver. It performs no I/O itself.
 */
import type {
  GameEvent,
  GameResult,
  GameSession,
  SeatIndex,
  SequencedEvents,
  SessionEvent,
  Viewer,
} from '@patriki/game-sdk';
import {
  ERROR_CODES,
  type ActionEnvelopeMessage,
  type ResultMessage,
  type ServerMessage,
  type SnapshotMessage,
} from '@patriki/protocol';

export type AuthorityMode = 'online' | 'lan' | 'offline';

export interface HostedMember {
  readonly connectionId: string;
  readonly viewer: Viewer;
}

export interface Delivery {
  readonly connectionId: string;
  readonly message: ServerMessage;
}

export interface SessionHostOptions {
  readonly mode: AuthorityMode;
  /** True only for the online server authority; it controls rating eligibility downstream. */
  readonly verified: boolean;
}

export class SessionHost<C, S, A, V, E extends GameEvent> {
  readonly #members = new Map<string, HostedMember>();

  constructor(
    readonly session: GameSession<C, S, A, V, E>,
    readonly options: SessionHostOptions,
  ) {}

  get members(): readonly HostedMember[] {
    return [...this.#members.values()];
  }

  memberOf(connectionId: string): HostedMember | undefined {
    return this.#members.get(connectionId);
  }

  /** Adds a connection and returns its snapshot plus presence notices for the others. */
  join(member: HostedMember): Delivery[] {
    this.#members.set(member.connectionId, member);
    const deliveries: Delivery[] = [
      { connectionId: member.connectionId, message: this.snapshotMessage(member.viewer) },
    ];
    if (member.viewer.kind === 'seat')
      deliveries.push(...this.#presence(member.viewer.seat, 'connected', member.connectionId));
    return deliveries;
  }

  leave(connectionId: string): Delivery[] {
    const member = this.#members.get(connectionId);
    this.#members.delete(connectionId);
    if (!member || member.viewer.kind !== 'seat') return [];
    return this.#presence(member.viewer.seat, 'disconnected', connectionId);
  }

  /** An action from a connection. The actor is the member's seat; the envelope cannot change it. */
  handleAction(connectionId: string, envelope: ActionEnvelopeMessage, now: number): Delivery[] {
    const member = this.#members.get(connectionId);
    if (!member) return [this.#error(connectionId, ERROR_CODES.notMember)];
    if (member.viewer.kind !== 'seat') {
      return [
        {
          connectionId,
          message: { t: 'session.reject', d: { actionId: envelope.actionId, code: ERROR_CODES.notSeated } },
        },
      ];
    }
    return this.submitForSeat(member.viewer.seat, envelope, now, connectionId);
  }

  /**
   * Submits on behalf of a seat the authority itself controls: AI seats, or the active seat of a
   * pass-and-play device. `replyTo` receives the ack or rejection.
   */
  submitForSeat(seat: SeatIndex, envelope: ActionEnvelopeMessage, now: number, replyTo?: string): Delivery[] {
    const outcome = this.session.submit(envelope, seat, now);
    const reply = (message: ServerMessage): Delivery[] =>
      replyTo === undefined ? [] : [{ connectionId: replyTo, message }];
    switch (outcome.status) {
      case 'rejected':
        return reply({
          t: 'session.reject',
          d: outcome.params
            ? { actionId: envelope.actionId, code: outcome.code, params: outcome.params }
            : { actionId: envelope.actionId, code: outcome.code },
        });
      case 'duplicate':
        return reply({ t: 'session.ack', d: { actionId: envelope.actionId, seq: outcome.seq } });
      case 'accepted': {
        const deliveries = reply({ t: 'session.ack', d: { actionId: envelope.actionId, seq: outcome.seq } });
        deliveries.push(...this.#broadcastBatch(outcome.batch));
        if (this.session.status !== 'active') deliveries.push(...this.#broadcastEnded());
        return deliveries;
      }
    }
  }

  /** Missed events since `lastSeq`, or a fresh snapshot when they are outside the retained window. */
  handleResync(connectionId: string, lastSeq: number): Delivery[] {
    const member = this.#members.get(connectionId);
    if (!member) return [this.#error(connectionId, ERROR_CODES.notMember)];
    const batches = this.session.eventsSince(member.viewer, lastSeq);
    if (batches === 'snapshot') return [{ connectionId, message: this.snapshotMessage(member.viewer) }];
    if (batches.length === 0) return [];
    return [{ connectionId, message: this.#eventsMessage(batches, member.viewer) }];
  }

  snapshotMessage(viewer: Viewer): { t: 'session.snapshot'; d: SnapshotMessage } {
    const { session } = this;
    return {
      t: 'session.snapshot',
      d: {
        sessionId: session.id,
        gameId: session.definition.metadata.id,
        engineVersion: session.definition.metadata.engineVersion,
        seq: session.seq,
        view: session.viewFor(viewer),
        players: session.players.map((player) => ({
          seat: player.seat,
          displayName: player.displayName,
          kind: player.kind,
        })),
        yourSeat: viewer.kind === 'seat' ? viewer.seat : null,
        status: session.status,
        result: toResultMessage(session.result),
        activeSeats: [...session.activeSeats()],
      },
    };
  }

  #broadcastBatch(batch: SequencedEvents<SessionEvent<E>>): Delivery[] {
    return this.members.map((member) => ({
      connectionId: member.connectionId,
      message: this.#eventsMessage([this.session.filterBatch(batch, member.viewer)], member.viewer),
    }));
  }

  #eventsMessage(batches: readonly SequencedEvents<SessionEvent<E>>[], viewer: Viewer): ServerMessage {
    return {
      t: 'session.events',
      d: {
        sessionId: this.session.id,
        batches: batches.map((batch) => ({
          seq: batch.seq,
          at: batch.at,
          events: batch.events.map(toEventMessage),
        })),
        view: this.session.viewFor(viewer),
        activeSeats: [...this.session.activeSeats()],
      },
    };
  }

  #broadcastEnded(): Delivery[] {
    const message: ServerMessage = {
      t: 'session.ended',
      d: {
        sessionId: this.session.id,
        result: toResultMessage(this.session.result),
        verified: this.options.verified,
      },
    };
    return this.members.map((member) => ({ connectionId: member.connectionId, message }));
  }

  #presence(seat: SeatIndex, status: 'connected' | 'disconnected', except: string): Delivery[] {
    return this.members
      .filter((member) => member.connectionId !== except)
      .map((member) => ({
        connectionId: member.connectionId,
        message: { t: 'session.presence', d: { sessionId: this.session.id, seat, status } },
      }));
  }

  #error(connectionId: string, code: string): Delivery {
    return { connectionId, message: { t: 'error', d: { code, retryable: false } } };
  }
}

function toEventMessage(event: GameEvent): { type: string } & Record<string, unknown> {
  return { ...event };
}

/** GameResult and the protocol result have the same JSON shape. */
export function toResultMessage(result: GameResult | null): ResultMessage | null {
  if (!result) return null;
  return {
    outcome: result.outcome,
    placements: result.placements.map((placement) =>
      placement.score === undefined ? { seat: placement.seat, rank: placement.rank } : { ...placement },
    ),
    reasonKey: result.reasonKey,
    ...(result.stats === undefined ? {} : { stats: result.stats }),
  };
}
