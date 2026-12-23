import { useEffect, useRef, useState } from 'react';

/** How near the side of the screen a touch has to start for the phone to take it as its own back swipe */
const EDGE = 48;
/** A back this soon after the phone took a touch came from that touch */
const GESTURE_MS = 2000;
/** Going back twice within this closes the stage */
const TWICE_MS = 3000;
/** Spare history entries, topped up on each tap: browsers skip ones added without a tap, and back can come several times in a row */
const SPARES = 3;

const spares = () => (window.history.state as { stageSpares?: number } | null)?.stageSpares ?? 0;
const topUp = () => {
  for (let n = spares() + 1; n <= SPARES; n++) window.history.pushState({ stageSpares: n }, '');
};
let tidying: number | undefined;
const tidy = () => { if (spares()) window.history.go(-spares()); };
// Left over when the page was reloaded with a stage open
tidy();

/**
 * Android and iPhone take a swipe from the side of the screen as "back", and a page can't turn that off. While
 * this is on, back uses up a spare history entry instead of leaving the page. `onEdgeSwipe` gets the side the
 * swipe came from and returns whether it did something with it. Any other back asks for a second one, then
 * calls `onLeave`. Returns whether to show that, and a handler for browsers that send back to the dialog.
 */
export function useBackGuard(onLeave: () => void, onEdgeSwipe?: (side: 'left' | 'right') => boolean) {
  const [asking, setAsking] = useState(false);
  const askedAt = useRef(0);
  const taken = useRef<{ side: 'left' | 'right'; at: number } | null>(null);

  const back = () => {
    const swipe = taken.current;
    taken.current = null;
    if (swipe && Date.now() - swipe.at < GESTURE_MS && onEdgeSwipe?.(swipe.side)) {
      askedAt.current = 0;
      setAsking(false);
    } else if (Date.now() - askedAt.current < TWICE_MS) {
      onLeave();
    } else {
      askedAt.current = Date.now();
      setAsking(true);
    }
  };
  const latest = useRef(back);
  useEffect(() => { latest.current = back; });

  useEffect(() => {
    if (!asking) return;
    const timer = window.setTimeout(() => setAsking(false), TWICE_MS);
    return () => window.clearTimeout(timer);
  }, [asking]);

  useEffect(() => {
    window.clearTimeout(tidying);
    topUp();
    let startX = 0;
    const onDown = (e: PointerEvent) => { if (e.isPrimary) { startX = e.clientX; taken.current = null; } };
    const onCancel = (e: PointerEvent) => {
      if (!e.isPrimary || e.pointerType !== 'touch') return;
      const side = startX <= EDGE ? 'left' : startX >= window.innerWidth - EDGE ? 'right' : null;
      if (side) taken.current = { side, at: Date.now() };
    };
    const onPop = () => {
      latest.current();
      // Out of spares before the next tap: better one the browser might skip than none
      if (!spares()) topUp();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointercancel', onCancel, true);
    window.addEventListener('pointerup', topUp, true);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointercancel', onCancel, true);
      window.removeEventListener('pointerup', topUp, true);
      window.removeEventListener('popstate', onPop);
      // Going back is slow to take effect, so not if a stage opens again straight away
      tidying = window.setTimeout(tidy);
    };
  }, []);

  return { asking, onBack: () => latest.current() };
}
