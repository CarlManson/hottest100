import type { CountdownResult, FamilyMember, Song } from '../types';
import { getWinningSongId, winnerPickPoints } from './scoring';

/**
 * Where a member's winner pick stands:
 * - none: no pick
 * - alive: not played yet, could still be #1
 * - won: it's the #1 song (+50)
 * - placed: it finished #2 or #3 (+20 / +10)
 * - out: played lower down (or the #1 is in and it never played)
 */
export type WinnerPickStatus = 'none' | 'alive' | 'won' | 'placed' | 'out';

export function getWinnerPickStatus(
  songId: string | undefined,
  countdownResults: CountdownResult[],
  hottest200Results: CountdownResult[]
): WinnerPickStatus {
  if (!songId) return 'none';
  const position = getPickPosition(songId, countdownResults, hottest200Results);
  if (position === 1) return 'won';
  if (winnerPickPoints(position) > 0) return 'placed';
  if (position !== undefined || getWinningSongId(countdownResults)) return 'out';
  return 'alive';
}

/** True when the pick has earned bonus points (#1, #2 or #3) */
export const pickScored = (status: WinnerPickStatus) => status === 'won' || status === 'placed';

/** Where a pick that's out actually landed, if it charted at all */
export function getPickPosition(
  songId: string,
  countdownResults: CountdownResult[],
  hottest200Results: CountdownResult[]
): number | undefined {
  return [...countdownResults, ...hottest200Results].find((r) => r.songId === songId)?.position;
}

export interface TippedSong {
  song: Song;
  names: string[];
  status: WinnerPickStatus;
  position?: number;
}

/** Songs members picked to win, still-alive and winning picks first, then by number of backers */
export function getTippedSongs(
  members: FamilyMember[],
  songs: Song[],
  countdownResults: CountdownResult[],
  hottest200Results: CountdownResult[]
): TippedSong[] {
  const backers = new Map<string, string[]>();
  for (const member of members) {
    if (!member.winnerSongId) continue;
    backers.set(member.winnerSongId, [...(backers.get(member.winnerSongId) ?? []), member.name]);
  }
  const order: Record<WinnerPickStatus, number> = { won: 0, placed: 1, alive: 2, out: 3, none: 4 };
  return [...backers.entries()]
    .flatMap(([songId, names]) => {
      const song = songs.find((s) => s.id === songId);
      if (!song) return [];
      return [{
        song,
        names,
        status: getWinnerPickStatus(songId, countdownResults, hottest200Results),
        position: getPickPosition(songId, countdownResults, hottest200Results),
      }];
    })
    .sort((a, b) =>
      order[a.status] - order[b.status] ||
      (a.status === 'placed' && b.status === 'placed' ? (a.position ?? 0) - (b.position ?? 0) : 0) ||
      b.names.length - a.names.length ||
      a.song.title.localeCompare(b.song.title)
    );
}

/** Names of members whose winner pick is the #1 song */
export function getWinnerPickers(members: FamilyMember[], countdownResults: CountdownResult[]): string[] {
  const winner = getWinningSongId(countdownResults);
  if (!winner) return [];
  return members.filter((m) => m.winnerSongId === winner).map((m) => m.name);
}

/**
 * The line under the song that's just played, when it was someone's tip:
 * - #1: who called it (or that nobody did)
 * - #2 / #3: who picks up the smaller bonus
 * - lower down: whose tip just went out
 * Null when the song wasn't tipped (or, at #1, when nobody tipped anything).
 */
export function tipCallout(songId: string, position: number, tipped: TippedSong[]): string | null {
  const tip = tipped.find((t) => t.song.id === songId);
  const points = winnerPickPoints(position);
  if (position === 1) {
    if (tipped.length === 0) return null;
    if (!tip) return 'Nobody called the #1.';
    return `Called it! ${joinNames(tip.names)} ${tip.names.length === 1 ? 'picks' : 'pick'} up +${points}`;
  }
  if (!tip) return null;
  if (points > 0) {
    return `Consolation prize! ${joinNames(tip.names)}'s tip lands at #${position}. +${points}${tip.names.length > 1 ? ' each' : ''}`;
  }
  return `That was ${joinNames(tip.names)}'s winner pick. Out at #${position}.`;
}

/** Members whose tip has scored, best first: [{ name, position, points }] */
export function getTipScorers(members: FamilyMember[], countdownResults: CountdownResult[]) {
  return members
    .flatMap((m) => {
      if (!m.winnerSongId) return [];
      const position = countdownResults.find((r) => r.songId === m.winnerSongId)?.position;
      const points = winnerPickPoints(position);
      return points > 0 && position !== undefined ? [{ name: m.name, position, points }] : [];
    })
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
}

/** "Sam", "Sam and Jo", "Sam, Jo and Alex" */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
