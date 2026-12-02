import type { Song } from '../types';
import { artistScore, normalise, titleScore } from './triplejMatch';

export interface SongLookalike {
  song: Song;
  /** Same song: same title once tidied, and the same artist */
  exact: boolean;
}

const MIN_TITLE = 0.75;
const MIN_ARTIST = 0.5;

/**
 * Catalogue songs that look like the one being typed in, best first.
 * Uses the same tidy-up as the triple j matcher, so "Texas Hold ’Em (feat. X)" and
 * "texas hold em" count as the same title, and accents, case and punctuation don't matter.
 * With no artist yet, any close title is shown so people spot it before typing more.
 */
export function findSongLookalikes(title: string, artist: string, songs: Song[], limit = 4): SongLookalike[] {
  const t = normalise(title);
  if (t.length < 2) return [];
  const hasArtist = normalise(artist).length >= 2;

  return songs
    .map((song) => {
      const ts = titleScore(title, song.title);
      const as = hasArtist ? artistScore(artist, song.artist) : 0;
      return { song, ts, as };
    })
    .filter(({ ts, as }) => ts >= MIN_TITLE && (!hasArtist || as >= MIN_ARTIST || ts === 1))
    .sort((a, b) => b.ts * 0.7 + b.as * 0.3 - (a.ts * 0.7 + a.as * 0.3))
    .slice(0, limit)
    .map(({ song, ts, as }) => ({ song, exact: ts === 1 && hasArtist && as >= 0.9 }));
}
