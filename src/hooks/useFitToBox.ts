import { useLayoutEffect, useState } from 'react';

const TV_LAYOUT_QUERY = '(min-width: 1024px)';

/**
 * Keeps a block inside its parent on a TV: when the content is taller than the parent's
 * content box, it is shrunk (CSS transform via `--tv-fit`) until it fits, so nothing runs
 * off the bottom of the screen. The transform doesn't change layout, so measuring the
 * content's natural height can't feed back into itself. Phones (stacked, scrolling layout)
 * are left alone.
 */
export function useFitToBox<T extends HTMLElement>() {
  // A callback ref, so the effect runs again when TV mode swaps layouts (pre-countdown → live)
  const [el, ref] = useState<T | null>(null);

  useLayoutEffect(() => {
    const box = el?.parentElement;
    if (!el || !box) return;

    const media = window.matchMedia(TV_LAYOUT_QUERY);
    let frame = 0;

    const fit = () => {
      frame = 0;
      let scale = 1;
      if (media.matches) {
        const style = getComputedStyle(box);
        const available = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
        const needed = el.scrollHeight;
        if (needed > 0 && available > 0 && needed > available) {
          // A hair under, so rounding never leaves a sliver cut off
          scale = Math.max(0.5, (available / needed) * 0.99);
        }
      }
      el.style.setProperty('--tv-fit', String(scale));
      el.classList.toggle('is-shrunk', scale < 1);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(fit);
    };

    fit();
    const resize = new ResizeObserver(schedule);
    resize.observe(box);
    resize.observe(el);
    // Images and new songs change the content's height without resizing the box
    const mutations = new MutationObserver(schedule);
    mutations.observe(el, { childList: true, subtree: true, characterData: true });
    el.addEventListener('load', schedule, true);
    media.addEventListener?.('change', schedule);
    window.addEventListener('resize', schedule);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      el.removeEventListener('load', schedule, true);
      media.removeEventListener?.('change', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [el]);

  return ref;
}
