/** Protocol limits (docs/HYBRID_NETWORKING.md §3.1, docs/SECURITY.md). Authorities enforce all of them. */
export const LIMITS = {
  /** Largest LAN text frame accepted by a host. */
  lanFrameMaxBytes: 16 * 1024,
  /** Socket.IO `maxHttpBufferSize` for the online server (default 1 MB lowered). */
  onlineMessageMaxBytes: 32 * 1024,
  /** Serialized game action. */
  actionPayloadMaxBytes: 4 * 1024,
  displayNameMaxLength: 32,
  /** Action ids remembered for duplicate detection. */
  idempotencyWindow: 256,
  /** Event batches kept for resync. */
  retainedBatches: 256,
} as const;

export const TIMING = {
  /** Clients retry an unacknowledged action with the same actionId. */
  ackTimeoutMs: 5_000,
  ackRetries: 3,
  lanPingIntervalMs: 5_000,
  lanPeerTimeoutMs: 15_000,
  onlineDisconnectGraceMs: 60_000,
  lanDisconnectGraceMs: 90_000,
} as const;

/** Rate limits per connection (token buckets). */
export const RATE_LIMITS = {
  /** Session actions: burst 10, refill 5 per second. */
  actions: { capacity: 10, refillPerSecond: 5 },
  /** All other messages: burst 20, refill 10 per second. */
  messages: { capacity: 20, refillPerSecond: 10 },
  /** LAN join attempts per remote address: burst 5, refill 1 every 10 seconds. */
  joins: { capacity: 5, refillPerSecond: 0.1 },
} as const;

/** UTF-8 byte length of a string without platform APIs. */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}
