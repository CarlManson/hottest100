import React from 'react';
import type { FamilyMember } from '../types';
import { MateAvatar } from './MateAvatar';

interface PickerChipsProps {
  pickers: FamilyMember[] | undefined;
  /** The mate using this device, shown first and highlighted */
  myMateId?: string | null;
  /** Chips shown before "+N" */
  max?: number;
  className?: string;
}

/** Small name chips for the mates who picked a song */
export const PickerChips: React.FC<PickerChipsProps> = ({ pickers, myMateId, max = 4, className = '' }) => {
  if (!pickers || pickers.length === 0) return null;
  const sorted = [...pickers].sort((a, b) => Number(b.id === myMateId) - Number(a.id === myMateId));
  const shown = sorted.slice(0, max);
  const extra = sorted.length - shown.length;
  return (
    <div className={`picker-chips ${className}`} aria-label={`Picked by ${pickers.map((p) => p.name).join(', ')}`}>
      {shown.map((p) => (
        <span key={p.id} className={`picker-chip ${p.id === myMateId ? 'is-you' : ''}`}>
          <MateAvatar member={p} />
          {p.id === myMateId ? 'You' : p.name}
        </span>
      ))}
      {extra > 0 && <span className="picker-chip picker-chip--more">+{extra}</span>}
    </div>
  );
};
