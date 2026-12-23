import { useRef, type MouseEvent, type PointerEvent } from 'react';

/** How far left counts as a swipe (a share of the width, up to a limit), or how fast (px per ms) for a flick */
const far = (el: HTMLElement) => Math.min(el.offsetWidth * 0.28, 120);
const FAST = 0.5;
/** Less than this is a tap */
const SLOP = 8;

/**
 * Swipe an element's first child off to the left, by touch or by dragging with a mouse. Spread the result on
 * the element, which needs `touch-action: pan-y`. While it moves, the child gets the transform and
 * `--rejecting` (0 to 1). `onAway` gets how far it had moved when it was let go.
 */
export function useSwipeAway(onAway: (from: number) => void) {
  const drag = useRef<{ id: number; x: number; y: number; dx: number; at: number; moving: boolean } | null>(null);
  /** A drag that ends over a button would otherwise press it */
  const blockClick = useRef(false);

  const draw = (el: HTMLElement, dx: number | null) => {
    const card = el.firstElementChild as HTMLElement | null;
    if (!card) return;
    el.classList.toggle('is-dragging', dx !== null);
    // Nothing is to the right, so it only gives a little that way
    card.style.transform = dx === null ? '' : `translateX(${dx > 0 ? dx * 0.15 : dx}px) rotate(${Math.min(dx, 0) * 0.03}deg)`;
    card.style.setProperty('--rejecting', dx === null ? '0' : String(Math.min(1, Math.max(0, -dx) / far(el))));
  };

  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      blockClick.current = false;
      if (!e.isPrimary || e.button !== 0) return;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, at: e.timeStamp, moving: false };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      d.dx = e.clientX - d.x;
      if (!d.moving) {
        if (Math.abs(d.dx) < SLOP || Math.abs(d.dx) < Math.abs(e.clientY - d.y)) return;
        d.moving = true;
        blockClick.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      draw(e.currentTarget, d.dx);
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      if (!d.moving) return;
      draw(e.currentTarget, null);
      const speed = -d.dx / Math.max(1, e.timeStamp - d.at);
      if (-d.dx > far(e.currentTarget) || (-d.dx > SLOP * 4 && speed > FAST)) onAway(d.dx);
    },
    onPointerCancel: (e: PointerEvent<HTMLElement>) => {
      if (drag.current?.moving) draw(e.currentTarget, null);
      drag.current = null;
    },
    onClickCapture: (e: MouseEvent) => {
      if (!blockClick.current) return;
      blockClick.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}
