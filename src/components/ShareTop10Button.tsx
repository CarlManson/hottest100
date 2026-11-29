import React, { useState } from 'react';
import type { FamilyMember } from '../types';
import { useApp } from '../context/AppContext';
import { Icon } from './icons/Icon';

interface ShareTop10ButtonProps {
  member: FamilyMember;
  className?: string;
  /** Button text; defaults to "Share top 10" */
  children?: React.ReactNode;
}

/** Makes a picture of a mate's top 10 and opens the share sheet (or downloads it on a computer) */
export const ShareTop10Button: React.FC<ShareTop10ButtonProps> = ({ member, className = '', children }) => {
  const { songs, countdownResults, hottest200Results, getProfileForMember } = useApp();
  const [busy, setBusy] = useState(false);

  if (member.votes.length === 0) return null;

  const onClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      // Loaded on first use so the card code isn't in everyone's download
      const { drawShareCard, shareCard } = await import('../utils/shareCard');
      const blob = await drawShareCard({
        member,
        label: getProfileForMember(member.id)?.label,
        songs,
        countdownResults,
        hottest200Results,
      });
      await shareCard(blob, member.name);
    } catch (error) {
      console.error('Could not make the share card:', error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={onClick} disabled={busy} className={`share-top10-button ${className}`}>
      <Icon name="download" /> {busy ? 'Making it…' : children ?? 'Share top 10'}
    </button>
  );
};
