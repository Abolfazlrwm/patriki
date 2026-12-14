import { CATALOG_TAGS, type CatalogTag, type GameMetadata } from '@patriki/game-sdk';
import type { GameModule } from '@patriki/game-sdk/react';
import type { Translate } from '../translate';

export { CATALOG_TAGS, type CatalogTag };

/** Which play modes this build can offer for a game (online needs a reachable game server). */
export interface ModeAvailability {
  readonly online: boolean;
  readonly lan?: boolean;
}

export function playerCountLabel(metadata: GameMetadata, t: Translate): string {
  const { min, max } = metadata.players;
  return min === max ? t('catalog.players.exact', { count: min }) : t('catalog.players.range', { min, max });
}

/** Single-player play is offered when a game can be played by one person. */
export const isSoloGame = (metadata: GameMetadata) => metadata.players.min === 1;

export function minutesLabel(metadata: GameMetadata, t: Translate): string {
  return t('catalog.minutes', { min: metadata.estimatedMinutes.min, max: metadata.estimatedMinutes.max });
}

/** Mode badges that are true for this build: never advertise online play where it cannot work. */
export function modeKeys(metadata: GameMetadata, availability: ModeAvailability): string[] {
  const keys: string[] = [];
  if (isSoloGame(metadata)) keys.push('catalog.mode.solo');
  if (metadata.modes.offlineAI) keys.push('catalog.mode.ai');
  if (metadata.modes.localMultiplayer) keys.push('catalog.mode.local');
  if (metadata.modes.lan && availability.lan) keys.push('lan.title');
  if (metadata.modes.online && availability.online) keys.push('catalog.mode.online');
  return keys;
}

/** Folds case, Arabic/Persian letter variants and zero-width characters for search matching. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\u200c|\u200d|\u200e|\u200f/g, '')
    .replace(/\u064a/g, '\u06cc')
    .replace(/\u0643/g, '\u06a9')
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterGames(
  modules: readonly GameModule[],
  query: string,
  tag: CatalogTag | 'all',
  t: Translate,
): GameModule[] {
  const needle = normalizeSearch(query);
  return modules.filter((module) => {
    const { metadata } = module;
    if (tag !== 'all' && !(metadata.tags ?? []).includes(tag)) return false;
    if (!needle) return true;
    const haystack = normalizeSearch(
      [t(metadata.nameKey), t(metadata.descriptionKey), metadata.id.replace(/-/g, ' ')].join(' '),
    );
    return needle.split(' ').every((word) => haystack.includes(word));
  });
}

/** Games highlighted on the home screen, in order (only those present in the registry are shown). */
export const FEATURED: readonly string[] = [
  'connect-four',
  'chess',
  'backgammon',
  'ludo',
  'sudoku',
  'memory-match',
  'mastermind',
  'merge-2048',
];
