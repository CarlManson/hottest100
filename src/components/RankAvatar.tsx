import React from 'react';
import { MateAvatar } from './MateAvatar';

interface RankAvatarProps {
  member: { name: string; avatarPath?: string };
  /** Shared rank, or null for "no points yet" (shows a dash) */
  rank: number | null;
  className?: string;
}

/** The rank badge and the mate's avatar in one circle: the avatar sits faded behind the number, tinted gold/silver/bronze for the podium */
export const RankAvatar: React.FC<RankAvatarProps> = ({ member, rank, className = '' }) => {
  const tier = rank === null ? 'none' : rank <= 3 ? String(rank) : 'field';
  return (
    <span className={`rank-avatar rank-avatar--${tier} ${className}`}>
      <MateAvatar member={member} className="rank-avatar__face" noInitials />
      <span className="rank-avatar__number">{rank === null ? '–' : rank}</span>
    </span>
  );
};
