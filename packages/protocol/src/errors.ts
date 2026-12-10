/** Stable error codes sent in `error` and `session.reject` messages. */
export const ERROR_CODES = {
  protocolVersion: 'protocol.version',
  malformed: 'protocol.malformed',
  tooLarge: 'protocol.too-large',
  unexpected: 'protocol.unexpected',
  rateLimited: 'rate-limited',
  authRequired: 'auth.required',
  authInvalid: 'auth.invalid',
  joinRejected: 'join.rejected',
  sessionNotFound: 'session.not-found',
  notMember: 'session.not-member',
  notSeated: 'session.not-seated',
  /** Offline only: the AI failed or proposed an illegal move; a legal fallback move was played. */
  aiFailed: 'ai.failed',
  internal: 'internal',
} as const;
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
