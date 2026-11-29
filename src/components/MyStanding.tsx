import React, { useMemo } from 'react';
import type { CountdownResult, FamilyMember } from '../types';
import { useMyMate } from '../hooks/useMyMate';
import { ordinal, rankMap, rankMovesSinceLastSong } from '../utils/ranks';
import { getLeaderboard } from '../utils/scoring';
import { ShareTop10Button } from './ShareTop10Button';

interface MyStandingProps {
  /** Mates on the board being shown (a party's, or everyone) */
  members: FamilyMember[];
  /** Everyone, for the "Which mate are you?" list */
  allMembers: FamilyMember[];
  countdownResults: CountdownResult[];
  hottest200Results: CountdownResult[];
}

/**
 * "You're 3rd · 140 pts" for the mate on this device, or a "Which mate are you?" picker until they choose.
 * The choice is shared with song alerts and stays on this device only.
 */
export const MyStanding: React.FC<MyStandingProps> = ({ members, allMembers, countdownResults, hottest200Results }) => {
  const [myMateId, setMyMateId] = useMyMate();
  const leaderboard = useMemo(
    () => getLeaderboard(members, countdownResults, hottest200Results),
    [members, countdownResults, hottest200Results],
  );
  const me = leaderboard.find(e => e.member.id === myMateId);
  const started = countdownResults.length + hottest200Results.length > 0;

  if (members.length === 0) return null;
  // Picked a mate who isn't in the party being shown
  if (!me && allMembers.some(m => m.id === myMateId)) return null;

  if (!me) {
    return (
      <div className="my-standing my-standing--pick">
        <label htmlFor="my-standing-select" className="my-standing-label">Which mate are you?</label>
        <select
          id="my-standing-select"
          className="my-standing-select"
          value=""
          onChange={(e) => setMyMateId(e.target.value || null)}
        >
          <option value="">Pick your name</option>
          {[...allMembers].sort((a, b) => a.name.localeCompare(b.name)).map(m => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
      </div>
    );
  }

  const rank = rankMap(leaderboard).get(me.member.id) ?? 0;
  const tied = leaderboard.filter(e => e.score === me.score).length > 1;
  const move = started ? rankMovesSinceLastSong(members, countdownResults, hottest200Results).get(me.member.id) : undefined;

  const jumpToRow = () => {
    document.getElementById(`leaderboard-${me.member.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="my-standing">
      {started ? (
        <button type="button" className="my-standing-summary" onClick={jumpToRow} title={`${me.member.name}: show my row`}>
          {me.score === 0 ? (
            <span><strong>{me.member.name}</strong>, no points yet</span>
          ) : (
            <span>
              You're <strong>{tied ? `equal ${ordinal(rank)}` : ordinal(rank)}</strong> · {me.score} pts
            </span>
          )}
          {move ? (
            <span className={`rank-move ${move > 0 ? 'rank-move--up' : 'rank-move--down'}`}>
              {move > 0 ? '▲' : '▼'}{Math.abs(move)}
            </span>
          ) : null}
        </button>
      ) : (
        <span className="my-standing-summary">
          <span className="my-standing-name">{me.member.name}</span>
          <span>{me.member.votes.length}/10 picks in</span>
        </span>
      )}
      <ShareTop10Button member={me.member} className="my-standing-share">Share</ShareTop10Button>
      <button type="button" className="my-standing-change" onClick={() => setMyMateId(null)} aria-label="Not you? Change mate">
        Not you?
      </button>
    </div>
  );
};
