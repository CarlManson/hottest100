import React from 'react';
import { useAuth } from '../context/AuthContext';
import type { FamilyMember } from '../types';
import { useKnowsMyMate, useMyMate } from '../hooks/useMyMate';

interface ThisIsMeProps {
  /** The mate being edited */
  member: FamilyMember;
  members: FamilyMember[];
}

/**
 * "This is me" when editing a mate (Mates & Picks). Hidden from players with just one mate, who must be that mate;
 * the Admin and Host can edit anyone, so they always get it.
 * Saved as soon as it's ticked, on this device only, and shared with Home and song alerts.
 */
export const ThisIsMe: React.FC<ThisIsMeProps> = ({ member, members }) => {
  const { isStaff } = useAuth();
  const [myMateId, setMyMateId] = useMyMate();
  const known = useKnowsMyMate(members);
  if (known && !isStaff) return null;

  return (
    <label className="this-is-me flex items-center gap-2 mb-6 text-sm font-semibold text-gray-700 cursor-pointer">
      <input
        type="checkbox"
        className="w-5 h-5 accent-primary-500"
        checked={member.id === myMateId}
        onChange={(e) => setMyMateId(e.target.checked ? member.id : null)}
      />
      This is me
    </label>
  );
};
