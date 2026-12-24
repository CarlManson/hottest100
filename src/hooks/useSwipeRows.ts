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
 * Rows with `data-swipe-stuck` only give a little and spring back, but still call `onSwipe` so it can say why.
 * `data-swipe-stays` names a side that springs back once it has counted, for rows that don't leave that way, and
 * `data-swipe-only` the one side a row can go. Anything inside `data-swipe-ignore` never starts a swipe.
 * Rows with the same `data-swipe-group` go together to the left: the others get `data-swipe-with` once it would count.
 */
export function useSwipeRows(onSwipe: (id: string, side: 'left' | 'right') => void) {
  const drag = useRef<{ id: number; row: HTMLElement; x: number; y: number; dx: number; moving: boolean } | null>(null);
  /** A drag that ends over a button would otherwise press it */
  const blockClick = useRef(false);

  const slide = (row: HTMLElement, to: string) => { (row.firstElementChild as HTMLElement).style.transform = to; };
  const others = useRef<HTMLElement[]>([]);
  const markOthers = (row: HTMLElement, on: boolean) => {
    if (on === others.current.length > 0) return;
    others.current.forEach((r) => { delete r.dataset.swipeWith; });
    const { swipeGroup: group } = row.dataset;
    others.current = on && group ? [...row.parentElement!.querySelectorAll<HTMLElement>('[data-swipe-group]')].filter((r) => r !== row && r.dataset.swipeGroup === group) : [];
    others.current.forEach((r) => { r.dataset.swipeWith = ''; });
  };
  const settle = (row: HTMLElement) => { slide(row, ''); delete row.dataset.swiping; markOthers(row, false); };

  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      blockClick.current = false;
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-swipe-id]');
      if (!row || row.dataset.swiping || (e.target as HTMLElement).closest('[data-swipe-ignore]') || !e.isPrimary || e.button !== 0) return;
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
      if (d.row.dataset.swipeOnly === 'left') d.dx = Math.min(d.dx, 0);
      if (d.row.dataset.swipeStuck !== undefined) { d.row.dataset.swiping = 'stuck'; slide(d.row, `translateX(${d.dx * 0.12}px)`); return; }
      d.row.dataset.swiping = Math.abs(d.dx) > far(d.row) ? 'far' : 'yes';
      d.row.dataset.side = d.dx < 0 ? 'left' : 'right';
      markOthers(d.row, d.dx < -far(d.row));
      slide(d.row, `translateX(${d.dx}px)`);
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      if (!d.moving) return;
      if (Math.abs(d.dx) <= far(d.row)) { settle(d.row); return; }
      const side = d.dx < 0 ? 'left' : 'right';
      if (d.row.dataset.swipeStuck !== undefined || d.row.dataset.swipeStays === side) { settle(d.row); onSwipe(d.row.dataset.swipeId!, side); return; }
      d.row.dataset.swiping = 'off';
      slide(d.row, `translateX(${d.dx < 0 ? -100 : 100}%)`);
      window.setTimeout(() => { settle(d.row); onSwipe(d.row.dataset.swipeId!, side); }, OFF_MS);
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
