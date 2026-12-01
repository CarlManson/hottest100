import { useEffect, useState } from 'react';
import { whenCountdownDateLoaded } from './useCountdownSettings';

// Never hold the splash longer than this, even if something is slow or offline
const MAX_WAIT_MS = 6000;

// The display font (index.html loads it from Google Fonts). The splash doesn't use it, so the
// browser wouldn't fetch it until the page shows; ask for it now so text doesn't swap fonts later.
const loadDisplayFont = (): Promise<unknown> => {
  try {
    return Promise.all([
      document.fonts.load('800 1em Archivo'),
      document.fonts.load('600 1em Archivo'),
    ]);
  } catch {
    return Promise.resolve();
  }
};

/**
 * True once the first screen can paint in its final state: the login is checked, the app's data
 * has loaded, the countdown date is known and the display font is in. Only the first load counts,
 * so later reloads (realtime, archive) never bring the splash back.
 */
export function useFirstScreenReady(authReady: boolean, dataLoading: boolean): boolean {
  const [assetsReady, setAssetsReady] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([whenCountdownDateLoaded(), loadDisplayFont().catch(() => {})]).then(() => {
      if (!cancelled) setAssetsReady(true);
    });
    const timer = window.setTimeout(() => setTimedOut(true), MAX_WAIT_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Latches: once ready, stays ready (set during render, React's pattern for derived state)
  if (!ready && (timedOut || (authReady && !dataLoading && assetsReady))) setReady(true);

  return ready || timedOut || (authReady && !dataLoading && assetsReady);
}
