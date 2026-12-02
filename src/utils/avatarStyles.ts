// Cartoon avatars from DiceBear (dicebear.com), drawn in the browser: nothing is sent anywhere.
// Each style loads only when someone opens the avatar maker. Credits for the artists are in
// AVATAR_CREDITS (shown in the avatar maker); keep them when adding or changing styles.

export type AvatarStyleId = 'adventurer' | 'lorelei' | 'notionists' | 'bigSmile' | 'funEmoji' | 'bottts' | 'thumbs';

interface StyleInfo {
  id: AvatarStyleId;
  label: string;
  load: () => Promise<unknown>;
}

export const AVATAR_STYLES: StyleInfo[] = [
  { id: 'adventurer', label: 'Adventurer', load: () => import('@dicebear/adventurer') },
  { id: 'lorelei', label: 'Sketch', load: () => import('@dicebear/lorelei') },
  { id: 'notionists', label: 'Doodle', load: () => import('@dicebear/notionists') },
  { id: 'bigSmile', label: 'Big smile', load: () => import('@dicebear/big-smile') },
  { id: 'funEmoji', label: 'Emoji', load: () => import('@dicebear/fun-emoji') },
  { id: 'bottts', label: 'Robot', load: () => import('@dicebear/bottts') },
  { id: 'thumbs', label: 'Thumbs', load: () => import('@dicebear/thumbs') },
];

/** Who drew each style (the CC BY ones ask for this) */
export const AVATAR_CREDITS =
  'Cartoon avatars by DiceBear: Adventurer and Lorelei by Lisa Wischofsky, Notionists by Zoish, Big Smile by Ashley Seo, ' +
  'Fun Emoji by Davis Uche, Bottts by Pablo Stanley. Adventurer, Big Smile and Fun Emoji are CC BY 4.0.';

/** Light water colours behind every cartoon, so they sit with the 2026 look */
const BACKGROUNDS = ['bfe9f5', 'c9bdfb', 'ffd1f3', 'b9d0ff', 'c4f1e6', 'ffd9c7'];

/** A random seed: any text makes a different avatar */
export function newAvatarSeed(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** The cartoon as SVG text */
export async function makeAvatarSvg(styleId: AvatarStyleId, seed: string): Promise<string> {
  const style = AVATAR_STYLES.find((s) => s.id === styleId) ?? AVATAR_STYLES[0];
  const [{ createAvatar }, mod] = await Promise.all([import('@dicebear/core'), style.load()]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const avatar = createAvatar(mod as any, {
    seed,
    size: 256,
    backgroundColor: BACKGROUNDS,
    backgroundType: ['solid'],
  });
  return avatar.toString();
}
