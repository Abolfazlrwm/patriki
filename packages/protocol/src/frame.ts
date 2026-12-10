import { ERROR_CODES, type ErrorCode } from './errors.js';
import { LIMITS, utf8Length } from './limits.js';
import {
  clientMessageSchema,
  serverMessageSchema,
  type ClientMessage,
  type ServerMessage,
} from './messages.js';

export type DecodeResult<M> =
  | { readonly ok: true; readonly message: M }
  | { readonly ok: false; readonly code: ErrorCode; readonly detail: string };

/** Serializes a message as a LAN text frame `{"t":…,"d":…}`. */
export function encodeFrame(message: ClientMessage | ServerMessage): string {
  return JSON.stringify(message);
}

function decode<M>(
  text: string,
  maxBytes: number,
  parse: (value: unknown) => { success: true; data: M } | { success: false; error: { message: string } },
): DecodeResult<M> {
  if (utf8Length(text) > maxBytes)
    return { ok: false, code: ERROR_CODES.tooLarge, detail: `Frame exceeds ${maxBytes} bytes` };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, code: ERROR_CODES.malformed, detail: 'Frame is not valid JSON' };
  }
  const parsed = parse(value);
  return parsed.success
    ? { ok: true, message: parsed.data }
    : { ok: false, code: ERROR_CODES.malformed, detail: parsed.error.message };
}

/** Validates a frame received by an authority (host or server). Never throws. */
export function decodeClientFrame(
  text: string,
  maxBytes: number = LIMITS.lanFrameMaxBytes,
): DecodeResult<ClientMessage> {
  return decode(text, maxBytes, (value) => clientMessageSchema.safeParse(value));
}

/** Validates a frame received by a client. Never throws. */
export function decodeServerFrame(
  text: string,
  maxBytes: number = LIMITS.onlineMessageMaxBytes * 8,
): DecodeResult<ServerMessage> {
  return decode(text, maxBytes, (value) => serverMessageSchema.safeParse(value));
}

/** Validates an already-parsed client message (Socket.IO delivers objects, not text). */
export function validateClientMessage(value: unknown): DecodeResult<ClientMessage> {
  const parsed = clientMessageSchema.safeParse(value);
  return parsed.success
    ? { ok: true, message: parsed.data }
    : { ok: false, code: ERROR_CODES.malformed, detail: parsed.error.message };
}
