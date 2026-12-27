// Countdown day on the TV: what TV mode shows under the timer in the last hours before the start
// (TvPreShow.tsx draws it). Everything comes from the mates passed in, which are the selected party's.

import type { FamilyMember, Song } from '../types';
import { pickersBySong } from './pickers';

/** The pre-show runs for this long before the start */
export const PRE_SHOW_SECONDS = 12 * 60 * 60;
/** The colours heat up from here */
export const FINAL_SECONDS = 10 * 60;
/** The slides make way for the seconds */
export const LAST_MINUTE_SECONDS = 60;
/** The seconds fill the screen */
export const LAST_SECONDS = 10;
export const SLIDE_MS = 14_000;

const COVERS_ON_SLIDE = 5;

// How good something has to be to get a slide. With nothing worth saying, there's no slide.
const FAN_PICKS = 3;
const FEW_AUSSIE = 2;
const ALIKE_PICKS = 4;
const UNUSUAL_PICKS = 6;
const MIN_FAVOURITES = 3;
const MIN_TIPPERS = 3;
/** "Everything they picked is on someone else's list" says little with fewer full top 10s than this */
const MIN_CROWD = 5;

/** The last call starts this long before the picks lock */
export const LAST_CALL_SECONDS = 2 * 60 * 60;
/** Slides between one last call and the next */
const LAST_CALL_EVERY = 4;

/** A song on a slide, with the line under it (who picked or tipped it) */
export interface SlideSong {
  song: Song;
  names?: string[];
}

export type Slide =
  | { kind: 'mate'; key: string; mate: FamilyMember; picks: Song[]; story: MateStory }
  | { kind: 'favourites'; key: string; songs: SlideSong[] }
  | { kind: 'tips'; key: string; songs: SlideSong[] }
  | { kind: 'alike'; key: string; mates: [FamilyMember, FamilyMember]; shared: number; songs: SlideSong[] }
  | { kind: 'unusual'; key: string; mate: FamilyMember; count: number; songs: SlideSong[] }
  | { kind: 'last-call'; key: string; mates: Unfinished[] };

/** What's remarkable about a mate's picks, and the songs that show it (none = all of them) */
export type MateStory =
  | { kind: 'fan'; artist: string; count: number; songIds: string[] }
  | { kind: 'tip-left-out'; tip: Song }
  | { kind: 'all-aussie' }
  | { kind: 'few-aussie'; count: number; songIds: string[] }
  | { kind: 'crowd-pleaser' };

export interface Unfinished {
  mate: FamilyMember;
  picks: number;
  needsTip: boolean;
}

/** `?preshow=12` plays the pre-show as if the countdown started in 12 minutes, to try it before the day */
export function preShowPreviewMinutes(search = typeof window === 'undefined' ? '' : window.location.search): number | null {
  const raw = new URLSearchParams(search).get('preshow');
  if (raw === null) return null;
  const minutes = raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(minutes) && minutes > 0 ? Math.min(minutes, PRE_SHOW_SECONDS / 60) : 30;
}

/** The small copy of a cover (scripts/build-art-wall.py). Songs added since it ran don't have one. */
export function smallCoverUrl(thumbnail: string): string {
  const file = thumbnail.split('/').pop() ?? '';
  return `${import.meta.env.BASE_URL}covers/${file.replace(/\.[^.]*$/, '')}.webp`;
}

/** Mates still short of ten picks or without a winner tip, the furthest behind first */
export function unfinishedMates(members: FamilyMember[], tipsAvailable: boolean): Unfinished[] {
  return members
    .map((mate) => ({ mate, picks: mate.votes.length, needsTip: tipsAvailable && !mate.winnerSongId }))
    .filter((m) => m.picks < 10 || m.needsTip)
    .sort((a, b) => a.picks - b.picks || a.mate.name.localeCompare(b.mate.name));
}

/** The pairs with the most picks in common (at least four), all of them if it's a tie */
export function mostAlike(members: FamilyMember[]): { mates: [FamilyMember, FamilyMember]; songIds: string[] }[] {
  let best = ALIKE_PICKS;
  let pairs: { mates: [FamilyMember, FamilyMember]; songIds: string[] }[] = [];
  members.forEach((a, i) => {
    const mine = new Set(a.votes.map((v) => v.songId));
    for (const b of members.slice(i + 1)) {
      const songIds = b.votes.map((v) => v.songId).filter((id) => mine.has(id));
      if (songIds.length < best) continue;
      if (songIds.length > best) pairs = [];
      best = songIds.length;
      pairs.push({ mates: [a, b], songIds });
    }
  });
  return pairs;
}

/** Whoever has the most picks nobody else has. Null when it says nothing: a tiny party, not many, or a tie. */
export function mostUnusual(members: FamilyMember[]): { mate: FamilyMember; songIds: string[] } | null {
  const full = members.filter((m) => m.votes.length === 10);
  if (full.length < 3) return null;
  const pickers = pickersBySong(members);
  const alone = full.map((mate) => ({
    mate,
    songIds: mate.votes.map((v) => v.songId).filter((id) => pickers.get(id)?.length === 1),
  }));
  const count = Math.max(...alone.map((a) => a.songIds.length));
  const top = alone.filter((a) => a.songIds.length === count);
  if (count < UNUSUAL_PICKS || top.length > 1) return null;
  return { mate: top[0].mate, songIds: top[0].songIds };
}

/**
 * The most remarkable thing about each mate's top 10, for the mates who have one. Only full top 10s count,
 * and a story shared by more than a third of the party isn't one (unless it's only one mate's).
 */
export function mateStories(members: FamilyMember[], songs: Song[]): { mate: FamilyMember; story: MateStory }[] {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const full = members
    .map((mate) => ({ mate, picks: mate.votes.flatMap((v) => byId.get(v.songId) ?? []) }))
    .filter((m) => m.picks.length === 10);
  const pickers = pickersBySong(members);

  const tellers: ((mate: FamilyMember, picks: Song[]) => MateStory | null)[] = [
    (_, picks) => {
      const byArtist = new Map<string, string[]>();
      for (const p of picks) byArtist.set(p.artist, [...(byArtist.get(p.artist) ?? []), p.id]);
      const [artist, songIds] = [...byArtist].reduce((a, b) => (b[1].length > a[1].length ? b : a));
      return songIds.length >= FAN_PICKS ? { kind: 'fan', artist, count: songIds.length, songIds } : null;
    },
    (mate, picks) => {
      const tip = mate.winnerSongId ? byId.get(mate.winnerSongId) : undefined;
      return tip && !picks.includes(tip) ? { kind: 'tip-left-out', tip } : null;
    },
    (_, picks) => {
      const aussie = picks.filter((p) => p.isAustralian);
      if (aussie.length === picks.length) return { kind: 'all-aussie' };
      return aussie.length <= FEW_AUSSIE ? { kind: 'few-aussie', count: aussie.length, songIds: aussie.map((p) => p.id) } : null;
    },
    (_, picks) =>
      full.length >= MIN_CROWD && picks.every((p) => (pickers.get(p.id)?.length ?? 0) > 1) ? { kind: 'crowd-pleaser' } : null,
  ];

  const told = new Map<string, { mate: FamilyMember; story: MateStory }>();
  for (const tell of tellers) {
    const found = full.flatMap(({ mate, picks }) => {
      const story = tell(mate, picks);
      return story ? [{ mate, story }] : [];
    });
    for (const kind of new Set(found.map((f) => f.story.kind))) {
      const same = found.filter((f) => f.story.kind === kind);
      if (same.length > Math.max(1, full.length / 3)) continue;
      for (const f of same) if (!told.has(f.mate.id)) told.set(f.mate.id, f);
    }
  }
  return [...told.values()].sort((a, b) => a.mate.name.localeCompare(b.mate.name));
}

/** Every slide worth showing, with the mates' cards spread evenly through the ones about the whole party */
export function preShowSlides(members: FamilyMember[], songs: Song[]): Slide[] {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const find = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? []);
  const cards: Slide[] = mateStories(members, songs).map(({ mate, story }) => ({
    kind: 'mate',
    key: `mate-${mate.id}`,
    mate,
    picks: find([...mate.votes].sort((a, b) => a.rank - b.rank).map((v) => v.songId)),
    story,
  }));

  const features: Slide[] = [];
  const ranked = (groups: Map<string, string[]>) =>
    [...groups.entries()]
      .flatMap(([id, names]) => (byId.has(id) ? [{ song: byId.get(id)!, names }] : []))
      .sort((a, b) => b.names.length - a.names.length || a.song.title.localeCompare(b.song.title));

  const favourites = ranked(new Map([...pickersBySong(members)].map(([id, who]) => [id, who.map((m) => m.name)])))
    .filter((s) => s.names.length >= 2)
    .slice(0, COVERS_ON_SLIDE);
  if (favourites.length >= MIN_FAVOURITES) features.push({ kind: 'favourites', key: 'favourites', songs: favourites });

  const backers = new Map<string, string[]>();
  for (const m of members) if (m.winnerSongId) backers.set(m.winnerSongId, [...(backers.get(m.winnerSongId) ?? []), m.name]);
  const tippers = members.filter((m) => m.winnerSongId).length;
  const tips = tippers >= MIN_TIPPERS ? ranked(backers) : [];
  // A party can tip more songs than fit, so they get as many slides as they need
  for (let i = 0; i < tips.length; i += COVERS_ON_SLIDE) {
    features.push({ kind: 'tips', key: `tips-${i}`, songs: tips.slice(i, i + COVERS_ON_SLIDE) });
  }

  for (const { mates, songIds } of mostAlike(members).slice(0, 3)) {
    features.push({
      kind: 'alike',
      key: `alike-${mates[0].id}-${mates[1].id}`,
      mates,
      shared: songIds.length,
      songs: find(songIds).slice(0, COVERS_ON_SLIDE).map((song) => ({ song })),
    });
  }

  const unusual = mostUnusual(members);
  if (unusual) {
    features.push({
      kind: 'unusual',
      key: 'unusual',
      mate: unusual.mate,
      count: unusual.songIds.length,
      songs: find(unusual.songIds).slice(0, COVERS_ON_SLIDE).map((song) => ({ song })),
    });
  }

  const spread = (slides: Slide[]) => slides.map((slide, i) => ({ slide, at: (i + 0.5) / slides.length }));
  return [...spread(features), ...spread(cards)].sort((a, b) => a.at - b.at).map((s) => s.slide);
}

/**
 * The slide for turn `n`, with the last call after every few while anyone still has picks to finish.
 * Going by the clock (n = time / SLIDE_MS) keeps several TVs on the same slide.
 */
export function slideAt(n: number, slides: Slide[], unfinished: Unfinished[]): Slide | null {
  if (unfinished.length === 0) return slides[n % slides.length] ?? null;
  const perRound = Math.min(LAST_CALL_EVERY, slides.length);
  const at = n % (perRound + 1);
  if (at === perRound) return { kind: 'last-call', key: 'last-call', mates: unfinished };
  return slides[(Math.floor(n / (perRound + 1)) * perRound + at) % slides.length];
}

/** The final ten minutes as a countdown position, #100 to #2, so the TV heats up as it does on the way to #1 */
export function finalHeatPosition(secondsLeft: number | null): number | null {
  if (secondsLeft === null || secondsLeft <= 0 || secondsLeft > FINAL_SECONDS) return null;
  return Math.max(2, Math.ceil((secondsLeft / FINAL_SECONDS) * 100));
}
