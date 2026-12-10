import { useEffect, useState } from 'react';

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'play'; readonly gameId: string }
  | { readonly name: 'about' }
  | { readonly name: 'account' }
  | { readonly name: 'settings' };

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  const play = /^\/play\/([a-z0-9-]+)$/.exec(path);
  if (play?.[1]) return { name: 'play', gameId: play[1] };
  if (path === '/about') return { name: 'about' };
  if (path === '/account') return { name: 'account' };
  if (path === '/settings') return { name: 'settings' };
  return { name: 'home' };
}

export const hrefOf = (route: Route): string =>
  route.name === 'home' ? '#/' : route.name === 'play' ? `#/play/${route.gameId}` : `#/${route.name}`;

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
