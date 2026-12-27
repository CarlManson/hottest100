import { useEffect, useState } from 'react';

const secondsTo = (start: Date | null) => (start ? Math.max(0, Math.ceil((start.getTime() - Date.now()) / 1000)) : null);

/** Whole seconds until `start` (0 once it's passed, null with no date), changing right on each second */
export function useSecondsLeft(start: Date | null): number | null {
  const [left, setLeft] = useState(() => secondsTo(start));
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      setLeft(secondsTo(start));
      if (!start) return;
      const ms = start.getTime() - Date.now();
      // Aim for just after the next whole second, so a slow TV never skips one in the last ten
      if (ms > 0) timer = window.setTimeout(tick, (ms % 1000) + 15);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [start]);
  return left;
}
