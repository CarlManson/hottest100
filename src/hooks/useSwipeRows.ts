import { useRef, type MouseEvent, type PointerEvent } from 'react';

/** How far a row has to go to count: a share of its width, up to a limit */
const far = (row: HTMLElement) => Math.min(row.offsetWidth * 0.32, 130);
/** Less than this is a tap */
const SLOP = 10;
/** The row slides right off before anything changes, so it's clear which one it was */
const OFF_MS = 260;

/**
 * Swipe rows of a long list off to either side, by touch or by dragging with a mouse. Spread the result on the list,
 * so 1,000 rows share one set of handlers. Rows need `data-swipe-id` and `touch-action: pan-y`, and their first
 * child is what slides. A row gets `data-swiping`: "yes" while it moves, "far" once letting go would count,
 * "off" as it leaves, and `data-side` says which way. Only distance counts, not speed, so a flick while scrolling does nothing.
 */
export function useSwipeRows(onSwipe: (id: string) => void) {
  const drag = useRef<{ id: number; row: HTMLElement; x: number; y: number; dx: number; moving: boolean } | null>(null);
  /** A drag that ends over a button would otherwise press it */
  const blockClick = useRef(false);

  const slide = (row: HTMLElement, to: string) => { (row.firstElementChild as HTMLElement).style.transform = to; };
  const settle = (row: HTMLElement) => { slide(row, ''); delete row.dataset.swiping; };

  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      blockClick.current = false;
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-swipe-id]');
      if (!row || row.dataset.swiping || !e.isPrimary || e.button !== 0) return;
      drag.current = { id: e.pointerId, row, x: e.clientX, y: e.clientY, dx: 0, moving: false };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      d.dx = e.clientX - d.x;
      if (!d.moving) {
        // A mostly up-and-down move is a scroll
        if (Math.abs(d.dx) < SLOP || Math.abs(d.dx) < Math.abs(e.clientY - d.y) * 1.5) return;
        d.moving = true;
        blockClick.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      d.row.dataset.swiping = Math.abs(d.dx) > far(d.row) ? 'far' : 'yes';
      d.row.dataset.side = d.dx < 0 ? 'left' : 'right';
      slide(d.row, `translateX(${d.dx}px)`);
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      if (!d.moving) return;
      if (Math.abs(d.dx) <= far(d.row)) { settle(d.row); return; }
      d.row.dataset.swiping = 'off';
      slide(d.row, `translateX(${d.dx < 0 ? -100 : 100}%)`);
      window.setTimeout(() => { settle(d.row); onSwipe(d.row.dataset.swipeId!); }, OFF_MS);
    },
    onPointerCancel: () => {
      if (drag.current?.moving) settle(drag.current.row);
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
