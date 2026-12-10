import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { Schema } from './types.js';

export type SchemaResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly issues: readonly string[] };

/**
 * Synchronous Standard Schema validation. Authorities validate every untrusted value with this
 * before rules see it. Asynchronous schemas are rejected because the session runtime is synchronous.
 */
export function validateSchema<T>(schema: Schema<T>, value: unknown): SchemaResult<T> {
  const result = schema['~standard'].validate(value);
  if (result instanceof Promise) {
    return { ok: false, issues: ['Asynchronous schemas are not supported by the session runtime.'] };
  }
  if (result.issues) return { ok: false, issues: result.issues.map(formatIssue) };
  return { ok: true, value: result.value };
}

function formatIssue(issue: StandardSchemaV1.Issue): string {
  const path = (issue.path ?? [])
    .map((segment) => (typeof segment === 'object' ? String(segment.key) : String(segment)))
    .join('.');
  return path ? `${path}: ${issue.message}` : issue.message;
}
