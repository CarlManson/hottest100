import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './icons/Icon';

/** Goes last in a panel: a small button that floats at the bottom once someone is well down a long list */
export const ExplorerToTop: React.FC<{ label: string }> = ({ label }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [far, setFar] = useState(false);

  useEffect(() => {
    // On a computer All songs scrolls inside its panel, everything else with the page. Capture hears both
    const check = () => {
      const panel = ref.current?.parentElement;
      if (!panel) return;
      const inside = panel.querySelector('.explorer-song-list')?.scrollTop ?? 0;
      setFar(inside - panel.getBoundingClientRect().top > window.innerHeight);
    };
    window.addEventListener('scroll', check, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', check, { capture: true });
  }, []);

  const toTop = () => {
    const panel = ref.current?.parentElement;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    panel?.querySelector('.explorer-song-list')?.scrollTo({ top: 0, behavior });
    if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start', behavior });
  };

  return (
    <div ref={ref} className={`explorer-to-top${far ? ' is-far' : ''}`}>
      {far && <button type="button" aria-label={label} onClick={toTop}><Icon name="arrow-up" /> Top</button>}
    </div>
  );
};
