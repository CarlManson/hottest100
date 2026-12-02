// Mate avatars: where uploaded pictures live, and the fallback avatar every mate gets until they add one.
// Pictures sit in the public `avatars` storage bucket at "<mate id>/<file>" (supabase-add-avatars.sql).

export const AVATAR_BUCKET = 'avatars';
/** Uploaded pictures are squares this many pixels wide */
export const AVATAR_SIZE = 256;

const SUPABASE_URL = (import.meta.env?.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '') ?? '';

/** Public address of an uploaded avatar, or undefined when the mate has none */
export function avatarUrl(path: string | undefined | null): string | undefined {
  if (!path || !SUPABASE_URL) return undefined;
  return `${SUPABASE_URL}/storage/v1/object/public/${AVATAR_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** A new file name inside the mate's folder. Each upload gets a fresh name, so phones never show an old cached picture. */
export function newAvatarPath(memberId: string, ext: 'webp' | 'jpg' | 'png'): string {
  const stamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 8);
  return `${memberId}/${stamp}${random}.${ext}`;
}

/** One or two letters for the fallback avatar: first and last word ("Sam Lee" → "SL", "Carl" → "C") */
export function avatarInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = (w: string) => Array.from(w)[0] ?? '';
  const letters = words.length === 1 ? first(words[0]) : first(words[0]) + first(words[words.length - 1]);
  return letters.toLocaleUpperCase();
}

/** Same name, same number, on every device (FNV-1a) */
export function nameHash(name: string): number {
  let h = 0x811c9dc5;
  for (const ch of name.trim().toLowerCase()) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Water colours from the 2026 palette: [surface light, deep water] */
export const AVATAR_WATERS: ReadonlyArray<readonly [string, string]> = [
  ['#3fc8e4', '#2552c8'], // lagoon
  ['#9b84ff', '#2552c8'], // twilight
  ['#ff85e4', '#7b5cf0'], // anemone
  ['#ff8fb8', '#e04fb8'], // coral
  ['#5fe0c4', '#1f7fb8'], // reef
  ['#6fb6ff', '#7b5cf0'], // deep blue
  ['#ffb08a', '#e04fb8'], // sunset shallows
  ['#7fd8ff', '#18235c'], // trench
];

export interface FallbackAvatar {
  initials: string;
  water: readonly [string, string];
  /** Three bubbles: [cx, cy, r] on a 100×100 grid */
  bubbles: Array<[number, number, number]>;
  /** Wave height on the 100×100 grid */
  waveY: number;
}

/** Everything needed to draw a mate's fallback avatar, worked out from their name alone */
export function fallbackAvatar(name: string): FallbackAvatar {
  const h = nameHash(name);
  const pick = (shift: number, n: number) => (h >>> shift) % n;
  const side = pick(4, 2) === 0 ? 1 : -1; // bubbles rise on the left or the right
  const x = 50 + side * 30;
  return {
    initials: avatarInitials(name),
    water: AVATAR_WATERS[h % AVATAR_WATERS.length],
    bubbles: [
      [x + side * pick(6, 4), 68, 4 + pick(9, 2)],
      [x - side * 3, 52 - pick(11, 4), 3],
      [x + side * 2, 36 - pick(13, 4), 2],
    ],
    waveY: 70 + pick(15, 8),
  };
}
