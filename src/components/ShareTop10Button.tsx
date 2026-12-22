import React, { useState } from 'react';
import type { FamilyMember } from '../types';
import { useApp } from '../context/AppContext';
import { Icon } from './icons/Icon';

interface ShareTop10ButtonProps {
  member: FamilyMember;
}

/** Whether this browser can hand a picture to the share sheet (most phones; not every computer) */
const canShareImages = (): boolean => {
  try {
    return !!navigator.canShare?.({ files: [new File([''], 'top-10.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
};

/**
 * Makes a picture of a mate's top 10: "Save image" downloads it, "Share" opens the share sheet.
 * Android's share sheet has no save option, so both show; Share hides where files can't be shared.
 */
export const ShareTop10Button: React.FC<ShareTop10ButtonProps> = ({ member }) => {
  const { songs, countdownResults, hottest200Results, getProfileForMember } = useApp();
  const [busy, setBusy] = useState<'save' | 'share' | null>(null);
  const [canShare] = useState(canShareImages);

  if (member.votes.length === 0) return null;

  const makeCard = async (e: React.MouseEvent, action: 'save' | 'share') => {
    e.stopPropagation();
    if (busy) return;
    setBusy(action);
    try {
      // Loaded on first use so the card code isn't in everyone's download
      const { drawShareCard, downloadCard, shareCard } = await import('../utils/shareCard');
      const blob = await drawShareCard({
        member,
        label: getProfileForMember(member.id)?.label,
        songs,
        countdownResults,
        hottest200Results,
      });
      if (action === 'save') downloadCard(blob, member.name);
      else await shareCard(blob, member.name);
    } catch (error) {
      console.error('Could not make the share card:', error);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="share-top10">
      <button type="button" onClick={(e) => makeCard(e, 'save')} disabled={!!busy} className="share-top10-button is-save">
        <Icon name="download" /> {busy === 'save' ? 'Making it…' : 'Save image'}
      </button>
      {canShare && (
        <button type="button" onClick={(e) => makeCard(e, 'share')} disabled={!!busy} className="share-top10-button">
          <Icon name="share" /> {busy === 'share' ? 'Making it…' : 'Share'}
        </button>
      )}
    </div>
  );
};
