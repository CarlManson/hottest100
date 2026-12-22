import type { Song } from '../types';
import { matchEntry, normalise, similarity } from './triplejMatch';

export interface PasteMatch {
  /** What was pasted (two lines joined when the title and artist were on separate lines) */
  text: string;
  song: Song;
  /** A guess: only the title was given, or another song came close */
  unsure: boolean;
}

export interface PasteResult {
  matches: PasteMatch[];
  notFound: string[];
}

export const MAX_PASTE_LINES = 500;

const SPOTIFY_TRACK = /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})/g;
// Same tidy-up the fuzzy matcher uses for "close enough" titles
const MIN_TITLE = 0.8;

/** The Spotify track for a song, from the file name of its triple j clip (scripts/build-song-links.py) */
export function spotifyTrackFor(song: Song, tracks: Record<string, string>): string | undefined {
  const stem = song.previewUrl?.split('/').pop()?.replace(/\.[^.]*$/, '').toUpperCase();
  return stem ? tracks[stem] ?? tracks[stem.slice(0, 8)] : undefined;
}

/** "3. Song", "12) Song", "#4 Song", "- Song" → "Song" (but "99 Problems" and "3am" keep their numbers) */
const tidyLine = (line: string) => line.replace(/^\s*(?:#?\d{1,3}[.):]\s+|#\d{1,3}\s+|[-*•]\s+)/, '').trim();

/** Ways to read one line as artist and title, either way round */
function readings(line: string): { artist: string; title: string }[] {
  const out: { artist: string; title: string }[] = [];
  const splitAt = (pattern: RegExp) => {
    for (const m of line.matchAll(pattern)) {
      const left = line.slice(0, m.index).trim();
      const right = line.slice(m.index + m[0].length).trim();
      if (left && right) out.push({ artist: left, title: right }, { artist: right, title: left });
    }
  };
  splitAt(/\t+|\s+[-–—|]\s+/g);
  splitAt(/\s+by\s+/gi);
  splitAt(/\s*,\s*/g);
  return out;
}

/**
 * Finds the songs in a pasted list. Takes one song per line ("Artist - Title", "Title by Artist", a title
 * on its own), a title and artist on alternate lines (how a copied web page comes out), or Spotify links.
 */
export function matchPastedSongs(text: string, songs: Song[], spotifyTracks: Record<string, string> = {}): PasteResult {
  const byTitle = new Map<string, Song[]>();
  const titles = songs.map((song) => ({ song, key: normalise(song.title) }));
  for (const { song, key } of titles) byTitle.set(key, [...(byTitle.get(key) ?? []), song]);
  const byTrack = new Map<string, Song>();
  for (const song of songs) {
    const track = spotifyTrackFor(song, spotifyTracks);
    if (track) byTrack.set(track, song);
  }

  const find = (artist: string, title: string) => {
    const key = normalise(title);
    if (!key) return null;
    // The exact title first, then anything spelled close to it
    const close = byTitle.get(key) ?? titles.filter((t) => similarity(key, t.key) >= MIN_TITLE).map((t) => t.song);
    if (close.length === 0) return null;
    const match = matchEntry({ position: 0, artist, title }, close);
    return match.song ? { song: match.song, unsure: match.unsure, score: match.score } : null;
  };
  const best = (options: { artist: string; title: string }[]) =>
    options.map((o) => find(o.artist, o.title)).filter((m) => m !== null).sort((a, b) => b.score - a.score)[0];

  const result: PasteResult = { matches: [], notFound: [] };
  const seen = new Set<string>();
  const add = (match: PasteMatch) => {
    if (seen.has(match.song.id)) return;
    seen.add(match.song.id);
    result.matches.push(match);
  };

  const lines = text.split(/\r?\n/).map(tidyLine).filter(Boolean).slice(0, MAX_PASTE_LINES);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const links = [...line.matchAll(SPOTIFY_TRACK)];
    if (links.length > 0) {
      for (const [link, track] of links) {
        const song = byTrack.get(track);
        if (song) add({ text: link, song, unsure: false });
        else result.notFound.push(link);
      }
      continue;
    }

    const whole = best(readings(line));
    if (whole) {
      add({ text: line, song: whole.song, unsure: whole.unsure });
      continue;
    }

    const next = lines[i + 1];
    const pair = next && best([{ title: line, artist: next }, { title: next, artist: line }]);
    if (pair) {
      add({ text: `${line} / ${next}`, song: pair.song, unsure: pair.unsure });
      i++;
      continue;
    }

    const titled = byTitle.get(normalise(line)) ?? [];
    if (titled.length > 0) for (const song of titled) add({ text: line, song, unsure: true });
    else result.notFound.push(line);
  }
  return result;
}
