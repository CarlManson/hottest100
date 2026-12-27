import type { CountdownResult, FamilyMember } from '../types';
import { getPodiumQuip } from '../data/podiumQuips';
import { joinNames } from './winnerPick';

interface Entry {
  member: FamilyMember;
  score: number;
}

/** Long lists stop at three names, so the line stays readable on a TV */
const nameList = (entries: Entry[]) => {
  const names = entries.map((e) => e.member.name);
  return names.length > 4 ? joinNames([...names.slice(0, 3), `${names.length - 3} others`]) : joinNames(names);
};

/**
 * The end of the final commentary (#1, and #101 after a Hottest 200): everyone who finished on zero.
 * Mates whose picks all missed are kept apart from mates who never picked a song.
 */
export function zeroScorersLine(leaderboard: Entry[], loserName = ''): string {
  const zero = leaderboard.filter((e) => e.score === 0);
  const missed = zero.filter((e) => e.member.votes.length > 0);
  const noPicks = zero.filter((e) => e.member.votes.length === 0);
  const lines: string[] = [];
  if (missed.length === 1 && missed[0].member.name === loserName) {
    lines.push('Not a single point to show for it.');
  } else if (missed.length > 0) {
    lines.push(`${nameList(missed)} finished with a big fat zero.`);
  }
  if (noPicks.length > 0) {
    lines.push(`${nameList(noPicks)} never picked a song, so no points there${missed.length > 0 ? ' either' : ''}.`);
  }
  return lines.join(' ');
}

/** The line under the standings on Home and TV mode. Quiet through the Hottest 200 until #101 is in. */
export function standingsQuip(
  leaderboard: Entry[],
  countdownResults: CountdownResult[],
  hottest200Results: CountdownResult[]
): string {
  if (leaderboard.length === 0) return '';

  let position: number;
  if (hottest200Results.length > 0) {
    if (!hottest200Results.some((r) => r.position === 101)) return '';
    position = 101;
  } else if (countdownResults.length > 0) {
    position = Math.min(...countdownResults.map((r) => r.position));
  } else {
    return '';
  }

  const scorers = leaderboard.filter((e) => e.score > 0);
  if (scorers.length === 0) return getPodiumQuip(position, '', '', 0);

  const isFinal = position === 1 || position === 101;
  const finish = (quip: string, loserName?: string) =>
    [quip, isFinal ? zeroScorersLine(leaderboard, loserName) : ''].filter(Boolean).join(' ');

  const leader = leaderboard[0].member.name;
  if (scorers.length === 1) return finish(getPodiumQuip(position, leader, '', 0, undefined, true));

  const tied = scorers.filter((e) => e.score === leaderboard[0].score).map((e) => e.member.name);
  if (tied.length > 1) return finish(getPodiumQuip(position, '', '', 0, tied.slice(0, 3)));

  // The loser is the last mate who actually picked something, not someone who never played
  const playing = leaderboard.filter((e) => e.member.votes.length > 0 || e.score > 0);
  const loser = playing[playing.length - 1].member.name;
  return finish(getPodiumQuip(position, leader, loser, leaderboard[0].score - leaderboard[1].score), loser);
}
