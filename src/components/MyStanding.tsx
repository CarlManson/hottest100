import React, { useMemo } from 'react';
import type { CountdownResult, FamilyMember } from '../types';
import { useAuth } from '../context/AuthContext';
import { useMyMate } from '../hooks/useMyMate';
import { ordinal, rankMap } from '../utils/ranks';
import { getLeaderboard } from '../utils/scoring';
import { MateAvatar } from './MateAvatar';

interface MyStandingProps {
  /** Mates on the board being shown (a party's, or everyone) */
  members: FamilyMember[];
  /** Everyone, in case the party being shown leaves them out */
  allMembers: FamilyMember[];
  countdownResults: CountdownResult[];
  hottest200Results: CountdownResult[];
}

/**
 * "You're 3rd · 140 pts" for the mate on this device, once results are in. Who that is gets picked on
 * Mates & Picks (WhichMate); logged-out visitors can't get there, so they can clear a wrong one here.
 */
export const MyStanding: React.FC<MyStandingProps> = ({ members, allMembers, countdownResults, hottest200Results }) => {
  const [myMateId, setMyMateId] = useMyMate();
  const { isSignedIn } = useAuth();
  const leaderboard = useMemo(
    () => getLeaderboard(members, countdownResults, hottest200Results),
    [members, countdownResults, hottest200Results],
  );
  const me = leaderboard.find(e => e.member.id === myMateId);
  const started = countdownResults.length + hottest200Results.length > 0;

  const mate = allMembers.find(m => m.id === myMateId);

  if (!mate || !started) return null;

  const rank = me ? rankMap(leaderboard).get(me.member.id) ?? 0 : 0;
  const tied = !!me && leaderboard.filter(e => e.score === me.score).length > 1;

  const jumpToRow = () => {
    document.getElementById(`leaderboard-${mate.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="my-standing">
      <MateAvatar member={mate} />
      {!me ? (
        <span className="my-standing-summary">
          <span>You're <strong>{mate.name}</strong>, not in the party shown</span>
        </span>
      ) : (
        <button type="button" className="my-standing-summary" onClick={jumpToRow} title={`${me.member.name}: show my row`}>
          {me.score === 0 ? (
            <span><strong>{me.member.name}</strong>, no points yet</span>
          ) : (
            <span>
              You're <strong>{tied ? `equal ${ordinal(rank)}` : ordinal(rank)}</strong> · {me.score} pts
            </span>
          )}
        </button>
      )}
      {!isSignedIn && (
        <button type="button" className="my-standing-change" onClick={() => setMyMateId(null)}>
          Not you?
        </button>
      )}
    </div>
  );
};
