import { useEffect, useState } from 'react';

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'games' }
  | { readonly name: 'play'; readonly gameId: string }
  | { readonly name: 'online'; readonly gameId: string | null }
  | { readonly name: 'lan'; readonly gameId?: string }
  | { readonly name: 'about' }
  | { readonly name: 'account' }
  | { readonly name: 'settings' };

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  const play = /^\/play\/([a-z0-9-]+)$/.exec(path);
  if (play?.[1]) return { name: 'play', gameId: play[1] };
  const online = /^\/online(?:\/([a-z0-9-]+))?$/.exec(path);
  if (online) return { name: 'online', gameId: online[1] ?? null };
  if (path === '/games') return { name: 'games' };
  const lan = /^\/lan(?:\/([a-z0-9-]+))?$/.exec(path);
  if (lan) return lan[1] ? { name: 'lan', gameId: lan[1] } : { name: 'lan' };
  if (path === '/about') return { name: 'about' };
  if (path === '/account') return { name: 'account' };
  if (path === '/settings') return { name: 'settings' };
  return { name: 'home' };
}

export function hrefOf(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'play':
      return `#/play/${route.gameId}`;
    case 'online':
      return route.gameId ? `#/online/${route.gameId}` : '#/online';
    case 'lan':
      return route.gameId ? `#/lan/${route.gameId}` : '#/lan';
    case 'games':
    case 'about':
    case 'account':
    case 'settings':
      return `#/${route.name}`;
  }
}

/** Minimal hash routing: works on http(s), tauri:// and https://localhost without server rewrites. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
