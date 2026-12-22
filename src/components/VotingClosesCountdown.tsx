import React, { useEffect, useState } from 'react';
import { TRIPLEJ_VOTING_CLOSES_AT, TRIPLEJ_VOTING_URL } from '../utils/songsRelease';

/** A small countdown to triple j's voting closing, for under Home's big timer. Gone once it has closed. */
export const VotingClosesCountdown: React.FC = () => {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.floor((TRIPLEJ_VOTING_CLOSES_AT.getTime() - now) / 1000);
  const open = left > 0;

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;
  const parts = [
    { value: Math.floor(left / 86400), unit: 'd', label: 'days' },
    { value: Math.floor(left / 3600) % 24, unit: 'h', label: 'hours' },
    { value: Math.floor(left / 60) % 60, unit: 'm', label: 'minutes' },
    { value: left % 60, unit: 's', label: 'seconds' },
  ];
  return (
    <p className="voting-closes">
      <a href={TRIPLEJ_VOTING_URL} target="_blank" rel="noopener noreferrer">triple j voting</a> closes in{' '}
      <span className="voting-closes-time" role="timer">
        {parts.map((p) => <span key={p.unit}><strong>{String(p.value).padStart(2, '0')}</strong><abbr title={p.label}>{p.unit}</abbr></span>)}
      </span>
    </p>
  );
};
