/** Converts an explicit operator origin to a non-secret game route, not a credential callback. */
export function onlineServerUrl(input: string, gameId: string | null): string {
  const url = new URL(input);
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (
    input.length > 512 ||
    (input !== url.origin && input !== `${url.origin}/`) ||
    url.protocol !== 'https:' ||
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  )
    throw new Error('online.origin-invalid');
  if (gameId !== null && !/^[a-z0-9-]{1,64}$/.test(gameId)) throw new Error('online.origin-invalid');
  url.hash = gameId === null ? '/online' : `/online/${gameId}`;
  return url.href;
}
