import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { SerializationError } from './errors.js';
import type { JsonValue } from './types.js';

/**
 * Canonical JSON: object keys sorted by UTF-16 code unit order, no whitespace, finite numbers
 * only, `-0` written as `0`. Two equal states always produce the same string on every platform.
 */
export function canonicalJson(value: JsonValue): string {
  return write(value, '$');
}

function write(value: JsonValue, path: string): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new SerializationError(`Non-finite number at ${path}`);
      return Object.is(value, -0) ? '0' : JSON.stringify(value);
    case 'string':
      return JSON.stringify(value);
    case 'object': {
      if (Array.isArray(value)) {
        const items = value as readonly JsonValue[];
        return `[${items.map((item, index) => write(item, `${path}[${index}]`)).join(',')}]`;
      }
      const record = value as Readonly<Record<string, JsonValue>>;
      const keys = Object.keys(record).sort();
      const parts: string[] = [];
      for (const key of keys) {
        const child = record[key];
        if (child === undefined) throw new SerializationError(`Undefined value at ${path}.${key}`);
        parts.push(`${JSON.stringify(key)}:${write(child, `${path}.${key}`)}`);
      }
      return `{${parts.join(',')}}`;
    }
    case 'bigint':
    case 'function':
    case 'symbol':
    case 'undefined':
      throw new SerializationError(`Unsupported ${typeof value} at ${path}`);
  }
}

/** 64-bit state fingerprint (first 16 hex characters of SHA-256 over the canonical JSON). */
export function stateHash(value: JsonValue): string {
  return bytesToHex(sha256(utf8ToBytes(canonicalJson(value)))).slice(0, 16);
}

/** True when `a` and `b` are equal JSON values (compared canonically). */
export function jsonEquals(a: JsonValue, b: JsonValue): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

/** Recursively freezes plain data so accidental mutation throws in strict mode. */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
