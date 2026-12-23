import { useRef, type MouseEvent, type PointerEvent } from 'react';

/** How far counts as a swipe (a share of the width, up to a limit), or how fast (px per ms) for a flick */
const far = (el: HTMLElement) => Math.min(el.offsetWidth * 0.28, 120);
const FAST = 0.5;
/** Less than this is a tap */
const SLOP = 8;

/**
 * Swipe an element's first child off to either side, by touch or by dragging with a mouse. Spread the result
 * on the element, which needs `touch-action: pan-y`. While it moves, the child gets the transform, and
 * `--left` or `--right` (0 to 1) for how close it is to counting. The handlers get how far it had moved when
 * it was let go. Leave out `onRight` when there's nothing that way, and it only gives a little.
 */
export function useSwipeAway({ onLeft, onRight }: { onLeft: (from: number) => void; onRight?: (from: number) => void }) {
  const drag = useRef<{ id: number; x: number; y: number; dx: number; at: number; moving: boolean } | null>(null);
  /** A drag that ends over a button would otherwise press it */
  const blockClick = useRef(false);

  const draw = (el: HTMLElement, dx: number | null) => {
    const card = el.firstElementChild as HTMLElement | null;
    if (!card) return;
    el.classList.toggle('is-dragging', dx !== null);
    el.classList.toggle('is-right', dx !== null && dx > 0);
    const stuck = dx !== null && dx > 0 && !onRight;
    card.style.transform = dx === null ? '' : stuck ? `translateX(${dx * 0.15}px)` : `translateX(${dx}px) rotate(${dx * 0.03}deg)`;
    const reach = dx === null || stuck ? 0 : Math.max(-1, Math.min(1, dx / far(el)));
    card.style.setProperty('--left', String(Math.max(0, -reach)));
    card.style.setProperty('--right', String(Math.max(0, reach)));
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
      const moved = Math.abs(d.dx);
      const speed = moved / Math.max(1, e.timeStamp - d.at);
      if (moved > far(e.currentTarget) || (moved > SLOP * 4 && speed > FAST)) (d.dx < 0 ? onLeft : onRight)?.(d.dx);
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
