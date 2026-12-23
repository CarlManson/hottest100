import React, { useEffect, useState } from 'react';
import wall from '../data/artWall.json';
import { Icon } from './icons/Icon';
import { VsBadge } from './VsBadge';

const PAIRS = Math.floor(wall.faceOffs / 2);
const NEXT_PAIR_MS = 3500;

/** One cover from the Face-off strip (scripts/build-art-wall.py) */
export const StripCover: React.FC<{ at: number; className?: string }> = ({ at, className }) => (
  <span
    className={className}
    style={{
      backgroundImage: `url("${import.meta.env.BASE_URL}art-wall/face-offs.webp")`,
      backgroundSize: `${wall.faceOffs * 100}% 100%`,
      backgroundPosition: `${(at / (wall.faceOffs - 1)) * 100}% 0`,
    }}
  />
);

/** Home's Song Explorer section for visitors, under the timer: covers going head to head, and the way in */
export const HomeExplorer: React.FC<{ songCount: number; onOpen: () => void }> = ({ songCount, onOpen }) => {
  const [pair, setPair] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setPair((p) => (p + 1) % PAIRS), NEXT_PAIR_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section className="home-explorer" aria-labelledby="home-explorer-title">
      <div className="home-explorer-inner">
        <div className="home-explorer-text">
          <h2 id="home-explorer-title">Song Explorer</h2>
          <p className="home-explorer-hook">Can't get it down to ten?</p>
          <p>
            Go through all {songCount.toLocaleString()} songs, save every one you like, then put them head to head until you've got your ten. No login needed.
          </p>
          <button type="button" onClick={onOpen} className="home-explorer-button">Start exploring <Icon name="arrow-right" /></button>
        </div>
        <div className="home-explorer-arena" aria-hidden="true">
          <StripCover key={`l${pair}`} at={pair * 2} className="home-explorer-cover is-left" />
          <StripCover key={`r${pair}`} at={pair * 2 + 1} className="home-explorer-cover is-right" />
          <VsBadge key={`v${pair}`} />
        </div>
      </div>
    </section>
  );
};
