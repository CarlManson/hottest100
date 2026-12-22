import React, { useMemo, useState } from 'react';
import type { CountdownResult, FamilyMember } from '../types';
import { useKnowsMyMate, useMyMate } from '../hooks/useMyMate';
import { ordinal, rankMap } from '../utils/ranks';
import { getLeaderboard } from '../utils/scoring';
import { MateAvatar } from './MateAvatar';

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
 * Change brings the picker back at any time. A login that added just one mate is that mate, so it's never
 * asked, and before the first result there's nothing to show.
 * The choice is shared with song alerts and stays on this device only.
 */
export const MyStanding: React.FC<MyStandingProps> = ({ members, allMembers, countdownResults, hottest200Results }) => {
  const [myMateId, setMyMateId] = useMyMate();
  const known = useKnowsMyMate(allMembers);
  const [changing, setChanging] = useState(false);
  const leaderboard = useMemo(
    () => getLeaderboard(members, countdownResults, hottest200Results),
    [members, countdownResults, hottest200Results],
  );
  const me = leaderboard.find(e => e.member.id === myMateId);
  const started = countdownResults.length + hottest200Results.length > 0;

  if (allMembers.length === 0) return null;
  const mate = allMembers.find(m => m.id === myMateId);

  if (known && (!mate || !started)) return null;

  if (!mate || (changing && !known)) {
    return (
      <div className="my-standing my-standing--pick">
        <label htmlFor="my-standing-select" className="my-standing-label">Which mate are you?</label>
        <select
          id="my-standing-select"
          className="my-standing-select"
          value={mate?.id ?? ''}
          onChange={(e) => {
            setMyMateId(e.target.value || null);
            setChanging(false);
          }}
        >
          <option value="">{mate ? 'Nobody, just watching' : 'Pick your name'}</option>
          {[...allMembers].sort((a, b) => a.name.localeCompare(b.name)).map(m => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
        {mate && (
          <button type="button" className="my-standing-change" onClick={() => setChanging(false)}>Cancel</button>
        )}
      </div>
    );
  }

  const rank = me ? rankMap(leaderboard).get(me.member.id) ?? 0 : 0;
  const tied = !!me && leaderboard.filter(e => e.score === me.score).length > 1;

  const jumpToRow = () => {
    document.getElementById(`leaderboard-${mate.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="my-standing">
      <MateAvatar member={mate} />
      {started && !me ? (
        <span className="my-standing-summary">
          <span>You're <strong>{mate.name}</strong>, not in the party shown</span>
        </span>
      ) : started && me ? (
        <button type="button" className="my-standing-summary" onClick={jumpToRow} title={`${me.member.name}: show my row`}>
          {me.score === 0 ? (
            <span><strong>{me.member.name}</strong>, no points yet</span>
          ) : (
            <span>
              You're <strong>{tied ? `equal ${ordinal(rank)}` : ordinal(rank)}</strong> · {me.score} pts
            </span>
          )}
        </button>
      ) : (
        <span className="my-standing-summary">
          <span>You're <strong>{mate.name}</strong></span>
        </span>
      )}
      {!known && (
        <button type="button" className="my-standing-change" onClick={() => setChanging(true)} aria-label="Change which mate you are">
          Change
        </button>
      )}
    </div>
  );
};
