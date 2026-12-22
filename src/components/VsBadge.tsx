import React from 'react';

/** A 12-pointed burst */
const BURST = Array.from({ length: 24 }, (_, i) => {
  const angle = (i * Math.PI) / 12;
  const reach = i % 2 ? 36 : 50;
  return `${(50 + reach * Math.sin(angle)).toFixed(1)},${(50 - reach * Math.cos(angle)).toFixed(1)}`;
}).join(' ');

/** The yellow VS between two songs (Face-off, its button in My list, and Explorer's section on Home) */
export const VsBadge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`vs-badge ${className}`} aria-hidden="true">
    <svg viewBox="0 0 100 100"><polygon points={BURST} /></svg>
    <span>VS</span>
  </span>
);
