/** Client address used for rate limiting. No proxy is trusted in Phase 1 (no X-Forwarded-For). */
export function clientAddress(request: {
  readonly ip?: string;
  readonly socket?: { readonly remoteAddress?: string };
}): string {
  return request.ip ?? request.socket?.remoteAddress ?? 'unknown';
}
