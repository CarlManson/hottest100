import React from 'react';
import type { FamilyMember } from '../types';
import { useKnowsMyMate, useMyMate } from '../hooks/useMyMate';

interface WhichMateProps {
  /** Everyone, whichever party is being shown */
  members: FamilyMember[];
}

/**
 * "Which mate are you?" on Mates & Picks. Hidden when the login makes it clear (it added just one mate).
 * The choice is shared with Home and song alerts and stays on this device only.
 */
export const WhichMate: React.FC<WhichMateProps> = ({ members }) => {
  const [myMateId, setMyMateId] = useMyMate();
  const known = useKnowsMyMate(members);
  if (known || members.length === 0) return null;
  const mate = members.find((m) => m.id === myMateId);

  return (
    <label className="which-mate">
      <span className="which-mate-label">Which mate are you?</span>
      <select className="which-mate-select" value={mate?.id ?? ''} onChange={(e) => setMyMateId(e.target.value || null)}>
        <option value="">{mate ? 'Nobody, just watching' : 'Pick your name'}</option>
        {[...members].sort((a, b) => a.name.localeCompare(b.name)).map((m) => (
          <option key={m.id} value={m.id}>{m.name}</option>
        ))}
      </select>
    </label>
  );
};
