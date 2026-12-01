import React, { useState } from 'react';
import wall from '../data/artWall.json';

// A tilted wall of every cover in the song list, drifting slowly behind Home's pre-countdown timer.
// The covers come pre-shrunk and packed into long strips (scripts/build-art-wall.py), so the whole wall
// is a few small WebP files instead of hundreds of 700KB covers. Each row is one strip, repeated
// side by side and slid along with a transform, alternate rows going opposite ways.

/** Rows on screen. Phones reuse the first few strips (already downloaded) to fill the taller screen. */
const ROWS_ON_SCREEN = 12;
const PHONE_STRIPS = 4;

interface ArtWallProps {
  className?: string;
}

export const ArtWall: React.FC<ArtWallProps> = ({ className = '' }) => {
  // Worked out once: the wall doesn't need to change if the window is resized
  const [rows] = useState(() => {
    const phone = typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches;
    const strips = phone ? wall.rows.slice(0, PHONE_STRIPS) : wall.rows;
    if (strips.length === 0) return [];
    return Array.from({ length: ROWS_ON_SCREEN }, (_, i) => {
      const strip = strips[i % strips.length];
      // A reused strip starts part-way along, so the same covers don't line up in a column
      const lap = Math.floor(i / strips.length);
      return { ...strip, key: i, reverse: i % 2 === 1, offset: (lap * 0.37) % 1 };
    });
  });

  if (rows.length === 0) return null;

  return (
    <div className={`art-wall ${className}`} aria-hidden="true">
      <div className="art-wall__tilt">
        {rows.map((row) => (
          <div key={row.key} className="art-wall__row">
            <div
              className={`art-wall__track ${row.reverse ? 'is-reverse' : ''}`}
              style={{
                backgroundImage: `url("${import.meta.env.BASE_URL}art-wall/${row.src}")`,
                '--tiles': row.tiles,
                '--offset': row.offset,
              } as React.CSSProperties}
            />
          </div>
        ))}
      </div>
    </div>
  );
};
