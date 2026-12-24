import type { FamilyMember, Song } from '../types';

/** Someone's Explorer list: ranked songs, best first (the first ten are their ten), and the ones they rejected (`cut`) */
export interface ExplorerList {
  songs: string[];
  cut: string[];
  /** Songs held at the number they're at. Everything else moves around them, and they sit out Face-off */
  locked?: string[];
}

export const TEN = 10;
export const EMPTY_LIST: ExplorerList = { songs: [], cut: [] };

export const locksOf = (list: ExplorerList) => list.locked ?? [];

const without = (ids: string[], id: string) => ids.filter((x) => x !== id);

/** Adds songs to the bottom, in order. Ones already in the list stay where they are; cut ones come back. */
export function addSongs(list: ExplorerList, ids: string[]): ExplorerList {
  const have = new Set(list.songs);
  const fresh = [...new Set(ids)].filter((id) => !have.has(id));
  if (fresh.length === 0) return list;
  const added = new Set(fresh);
  return { ...list, songs: [...list.songs, ...fresh], cut: list.cut.filter((id) => !added.has(id)) };
}

/** Takes a song out of the list (it doesn't go to the cut pile) */
export const removeSong = (list: ExplorerList, id: string): ExplorerList => ({ ...list, songs: without(list.songs, id) });

/**
 * Rejects songs: they go to the cut pile, newest first. Songs in the list can't be rejected (Carl's rule):
 * they have to be taken out of it first
 */
export function cutSongs(list: ExplorerList, ids: string[]): ExplorerList {
  const fresh = ids.filter((id) => !list.songs.includes(id));
  if (fresh.length === 0) return list;
  return { ...list, cut: [...fresh, ...list.cut.filter((id) => !fresh.includes(id))] };
}

/** Takes songs back out of the rejected pile, without adding them to the list */
export const uncutSongs = (list: ExplorerList, ids: string[]): ExplorerList => ({ ...list, cut: list.cut.filter((id) => !ids.includes(id)) });

/** Moves a song so it ends up at `rank` (1 = top). Ranks past either end go to that end. */
export function moveSong(list: ExplorerList, id: string, rank: number): ExplorerList {
  const from = list.songs.indexOf(id);
  if (from === -1) return list;
  const rest = without(list.songs, id);
  const to = Math.min(Math.max(Math.round(rank) - 1, 0), rest.length);
  if (to === from) return list;
  return { ...list, songs: [...rest.slice(0, to), id, ...rest.slice(to)] };
}

export const toggleLock = (list: ExplorerList, id: string): ExplorerList =>
  ({ ...list, locked: locksOf(list).includes(id) ? without(locksOf(list), id) : [...locksOf(list), id] });

/**
 * After any change: locked songs go back to the number they had before it, with the rest in order around them. One
 * can only move up when the list gets too short to reach its number. Locks on songs that have gone are dropped.
 */
export function holdLocks(before: ExplorerList, after: ExplorerList): ExplorerList {
  if (locksOf(after).length === 0) return after;
  const locked = locksOf(after).filter((id) => after.songs.includes(id));
  const held = locked.map((id) => ({ id, at: before.songs.indexOf(id) })).filter(({ at }) => at !== -1).sort((a, b) => a.at - b.at);
  const songs = after.songs.filter((id) => !held.some((h) => h.id === id));
  for (const { id, at } of held) songs.splice(at, 0, id);
  return { ...after, songs, locked };
}

export const topTen = (list: ExplorerList) => list.songs.slice(0, TEN);

export const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
export const sameList = (a: ExplorerList, b: ExplorerList) => sameIds(a.songs, b.songs) && sameIds(a.cut, b.cut) && sameIds(locksOf(a), locksOf(b));

/** What sending `ten` would change about someone's current picks */
export function voteChanges(ten: string[], votes: string[]) {
  return {
    goingIn: ten.filter((id) => !votes.includes(id)),
    comingOut: votes.filter((id) => !ten.includes(id)),
    staying: ten.filter((id) => votes.includes(id)),
  };
}

/** A mate's picks in rank order */
export const picksOf = (mate: FamilyMember | undefined) => (mate ? [...mate.votes].sort((a, b) => a.rank - b.rank).map((v) => v.songId) : []);

/** The songs to choose between when adding to someone's picks: theirs, then up to ten more from the list, best first */
export function mergeChoices(songs: string[], votes: string[]) {
  const extra = songs.filter((id) => !votes.includes(id)).slice(0, TEN);
  return { choices: [...votes, ...extra], start: [...votes, ...extra].slice(0, Math.max(TEN, votes.length)) };
}

export type BringInWay = 'bottom' | 'top' | 'replace';

/** Copies someone's picks into the list. No song ends up in it twice, and rejected ones come back. */
export function bringIn(list: ExplorerList, picks: string[], way: BringInWay): ExplorerList {
  if (way === 'bottom') return addSongs(list, picks);
  const top = [...new Set(picks)];
  const next = {
    ...list,
    songs: way === 'replace' ? top : [...top, ...list.songs.filter((id) => !top.includes(id))],
    cut: list.cut.filter((id) => !top.includes(id)),
  };
  return sameList(next, list) ? list : next;
}

/** The list as plain text, one "1. Artist - Song" per line, with a gap under number 10. Paste a list can read it back */
export function listAsText(songs: Pick<Song, 'artist' | 'title'>[]): string {
  const lines = songs.map((song, i) => `${i + 1}. ${song.artist} - ${song.title}`);
  return [lines.slice(0, TEN), lines.slice(TEN)].filter((part) => part.length > 0).map((part) => part.join('\n')).join('\n\n');
}
