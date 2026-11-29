import type { CountdownResult, FamilyMember } from '../types';
import { getLeaderboard } from './scoring';

interface ScoredEntry {
  member: { id: string };
  score: number;
}

/** Rank per member, with ties sharing a rank (1, 2, 2, 4). Expects entries sorted by score, highest first. */
export function rankMap(entries: ScoredEntry[]): Map<string, number> {
  const ranks = new Map<string, number>();
  entries.forEach((entry, i) => {
    const prev = entries[i - 1];
    ranks.set(entry.member.id, prev && prev.score === entry.score ? ranks.get(prev.member.id)! : i + 1);
  });
  return ranks;
}

/** The song revealed most recently: the highest spot so far in the countdown that's on (the Hottest 200 once it starts) */
export function latestResult(countdownResults: CountdownResult[], hottest200Results: CountdownResult[]) {
  const active = hottest200Results.length > 0 ? hottest200Results : countdownResults;
  return active.reduce<CountdownResult | undefined>((best, r) => (!best || r.position < best.position ? r : best), undefined);
}

/**
 * How many places each member moved with the latest song (+2 = up two, -1 = down one).
 * Worked out from the results, not from what this browser saw, so a fresh page load shows the same arrows.
 * Members who moved nowhere, or had no points either side, are left out.
 */
export function rankMovesSinceLastSong(
  members: FamilyMember[],
  countdownResults: CountdownResult[],
  hottest200Results: CountdownResult[],
): Map<string, number> {
  const moves = new Map<string, number>();
  const latest = latestResult(countdownResults, hottest200Results);
  if (!latest) return moves;
  const without = (list: CountdownResult[]) => list.filter((r) => r !== latest);
  const before = getLeaderboard(members, without(countdownResults), without(hottest200Results));
  const after = getLeaderboard(members, countdownResults, hottest200Results);
  const beforeRanks = rankMap(before);
  const afterRanks = rankMap(after);
  const scoreBefore = new Map(before.map((e) => [e.member.id, e.score]));
  for (const entry of after) {
    if (entry.score === 0 && !scoreBefore.get(entry.member.id)) continue;
    const move = beforeRanks.get(entry.member.id)! - afterRanks.get(entry.member.id)!;
    if (move !== 0) moves.set(entry.member.id, move);
  }
  return moves;
}

/** "1st", "2nd", "3rd", "11th" */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}
