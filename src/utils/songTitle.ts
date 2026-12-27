/**
 * Splits a title for big type: "Song [Ft. Someone] [Remix]" becomes "Song" and "Ft. Someone · Remix".
 * Only square brackets at the end, after a space: round ones are usually part of the name.
 * tv/index.html repeats this.
 */
export function splitSongTitle(title: string): { main: string; extra: string } {
  const match = title.match(/^(.*?\S)((?:\s+\[[^\]]+\])+)\s*$/);
  if (!match) return { main: title, extra: '' };
  const extra = match[2].trim().slice(1, -1).split(/\]\s+\[/).join(' · ');
  return { main: match[1], extra };
}
