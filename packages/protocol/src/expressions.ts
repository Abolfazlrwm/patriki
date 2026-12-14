/** Presentation-only text records. Never parse HTML, URI schemes or image source strings.
 * Older clients see readable plain text markers. References are resolved only inside an already
 * authorized page of chat; no message is fetched by a supplied ID. */
export const stickers = {
  sunbeam: 'feelings',
  hello: 'greetings',
  chuckle: 'feelings',
  giggle: 'feelings',
  gasp: 'feelings',
  wow: 'feelings',
  drizzle: 'feelings',
  softheart: 'greetings',
  steam: 'feelings',
  storm: 'feelings',
  ponder: 'feelings',
  study: 'play',
  'good-game': 'greetings',
  salute: 'greetings',
  'well-played': 'play',
  bow: 'greetings',
  bravo: 'celebrate',
  confetti: 'celebrate',
  champion: 'celebrate',
  laurel: 'celebrate',
  again: 'play',
  rewind: 'play',
  'nice-move': 'play',
  bullseye: 'play',
  oops: 'feelings',
  tumble: 'feelings',
  'lets-play': 'greetings',
  deal: 'play',
} as const;
export const emoji = {
  smile: '😊',
  heart: '❤️',
  clap: '👏',
  think: '🤔',
  spark: '✨',
  laugh: '😄',
  wave: '👋',
  surprise: '😮',
  leaf: '🌿',
  target: '🎯',
  trophy: '🏆',
  agree: '👍',
} as const;
export type StickerId = keyof typeof stickers;
export type EmojiId = keyof typeof emoji;
export type ExpressionId = `s.${StickerId}` | `e.${EmojiId}`;
export const expressionIds: ReadonlySet<string> = new Set([
  ...Object.keys(stickers).map((id) => `s.${id}`),
  ...Object.keys(emoji).map((id) => `e.${id}`),
]);
export function isExpression(value: unknown): value is ExpressionId {
  return typeof value === 'string' && expressionIds.has(value);
}
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function encodeExpression(id: ExpressionId, target?: string): string {
  if (!isExpression(id) || (target !== undefined && !uuid.test(target)))
    throw new Error('Invalid expression');
  return target ? `[patriki:1:${id}:${target}]` : `[patriki:1:${id}]`;
}
export function parseExpression(body: string): { id: ExpressionId; target: string | null } | null {
  if (body.length > 100) return null;
  const match = /^\[patriki:1:([se]\.[a-z-]+)(?::([a-fA-F0-9-]{36}))?\]$/.exec(body);
  if (!match || !isExpression(match[1]) || (match[2] && !uuid.test(match[2]))) return null;
  return { id: match[1], target: match[2] ?? null };
}

export function isStickerId(value: string): value is StickerId {
  return Object.hasOwn(stickers, value);
}
export function isEmojiId(value: string): value is EmojiId {
  return Object.hasOwn(emoji, value);
}
