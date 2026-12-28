import React, { memo, useMemo } from 'react';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent, type Modifier } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, type SortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Song } from '../types';
import { holdLocks, moveSong, TEN } from '../utils/explorerList';
import { SongArtwork } from './SongArtwork';
import { Icon } from './icons/Icon';

interface Props {
  ids: string[];
  songById: Map<string, Song>;
  locked: boolean;
  /** Songs held at the number they're at */
  held: ReadonlySet<string>;
  canLock: boolean;
  onMove: (id: string, rank: number) => void;
  onLock: (id: string) => void;
  /** Handlers from useSwipeRows: left takes a song out, right locks or unlocks it */
  swipe?: React.HTMLAttributes<HTMLElement>;
  onRemove: (id: string) => void;
  /** Opens the Move popup for a song */
  onMoreFor: (id: string) => void;
  /** Goes right under number 10, when the list runs past it */
  underTen?: React.ReactNode;
}

const upAndDownOnly: Modifier = ({ transform }) => ({ ...transform, x: 0, scaleX: 1, scaleY: 1 });

type NewIndex = (args: { id: string | number; activeIndex: number; overIndex: number }) => number;

/** Where every song would be with one dropped on another: locked ones don't budge, so the rest go around them */
function sorting(ids: string[], held: ReadonlySet<string>) {
  let last = { key: '', order: new Map<string, number>() };
  const placeOf = (index: number, active: number, over: number) => {
    const key = `${active} ${over}`;
    if (last.key !== key) {
      const before = { songs: ids, cut: [], locked: [...held] };
      const after = holdLocks(before, moveSong(before, ids[active], over + 1));
      last = { key, order: new Map(after.songs.map((id, i) => [id, i])) };
    }
    return last.order.get(ids[index]) ?? index;
  };
  const strategy: SortingStrategy = ({ rects, activeIndex, overIndex, index }) => {
    if (activeIndex < 0 || overIndex < 0) return null;
    const from = rects[index];
    const to = rects[placeOf(index, activeIndex, overIndex)];
    return from && to ? { x: to.left - from.left, y: to.top - from.top, scaleX: 1, scaleY: 1 } : null;
  };
  const getNewIndex: NewIndex = ({ id, activeIndex, overIndex }) => {
    const index = ids.indexOf(String(id));
    return activeIndex < 0 || overIndex < 0 ? index : placeOf(index, activeIndex, overIndex);
  };
  return { strategy, getNewIndex };
}

const RankedSong = memo<{ song: Song; locked: boolean; held: boolean; canLock: boolean; getNewIndex: NewIndex; onLock: (id: string) => void; onRemove: (id: string) => void; onMoreFor: (id: string) => void }>(({ song, locked, held, canLock, getNewIndex, onLock, onRemove, onMoreFor }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, newIndex } = useSortable({ id: song.id, disabled: { draggable: locked || held, droppable: locked }, getNewIndex });
  // Where it would land if dropped now, so the numbers and the ten stay right during a drag
  const rank = newIndex + 1;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-swipe-id={song.id}
      data-swipe-rank={rank}
      data-swipe-stays="right"
      data-swipe-only={canLock ? undefined : 'left'}
      className={`explorer-ranked is-mine${held ? ' is-held' : ''}${rank <= TEN ? ' is-in' : ''}${isDragging ? ' is-dragging' : ''}`}
    >
      <div className="explorer-ranked-row">
      {!locked && held && (
        <button type="button" className="explorer-handle is-lock" onClick={() => onLock(song.id)} aria-label={`Unlock ${song.title}, held at number ${rank}`} title="Unlock"><Icon name="lock" /></button>
      )}
      {!locked && !held && (
        <button type="button" data-swipe-ignore ref={setActivatorNodeRef} className="explorer-handle" {...attributes} {...listeners} aria-label={`Drag ${song.title}, number ${rank}`}>
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      )}
      <span className="explorer-rank">{rank}</span>
      <SongArtwork song={song} className="w-10 h-10 rounded" />
      <button type="button" className="explorer-song-text" aria-haspopup="dialog" onClick={() => onMoreFor(song.id)}>
        <span className="explorer-song-title">{song.title}</span>
        <span className="explorer-song-artist">{song.artist}</span>
      </button>
      {!locked && (
        <>
          {!held && <button type="button" className="explorer-icon-button" onClick={() => onMoreFor(song.id)} aria-label={`Move ${song.title}`} title="Move">
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M7 16V4M7 4L3.5 7.5M7 4l3.5 3.5M13 4v12M13 16l-3.5-3.5M13 16l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>}
          <button type="button" className="explorer-icon-button is-cut is-swipe-instead" onClick={() => onRemove(song.id)} aria-label={`Take ${song.title} out of my list`} title="Take out">
            <Icon name="close" />
          </button>
        </>
      )}
      </div>
    </li>
  );
});

/** The ranked list, with a line under number 10. Songs drag by their handle only, so scrolling never moves one. */
export const ExplorerRanking: React.FC<Props> = ({ ids, songById, locked, held, canLock, onMove, onLock, swipe, onRemove, onMoreFor, underTen }) => {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const announcements = useMemo(() => {
    const name = (id: string | number) => songById.get(String(id))?.title ?? 'Song';
    const place = (id: string | number) => ids.indexOf(String(id)) + 1;
    return {
      onDragStart: ({ active }: { active: { id: string | number } }) => `Picked up ${name(active.id)}, number ${place(active.id)}.`,
      onDragOver: ({ active, over }: { active: { id: string | number }; over: { id: string | number } | null }) =>
        over ? `${name(active.id)} is at number ${place(over.id)}.` : undefined,
      onDragEnd: ({ active, over }: { active: { id: string | number }; over: { id: string | number } | null }) =>
        over ? `${name(active.id)} is now number ${place(over.id)}.` : `${name(active.id)} went back.`,
      onDragCancel: ({ active }: { active: { id: string | number } }) => `${name(active.id)} went back to number ${place(active.id)}.`,
    };
  }, [ids, songById]);

  const { strategy, getNewIndex } = useMemo(() => sorting(ids, held), [ids, held]);

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onMove(String(active.id), ids.indexOf(String(over.id)) + 1);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[upAndDownOnly]}
      onDragEnd={handleDragEnd}
      accessibility={{ announcements, screenReaderInstructions: { draggable: 'Press space to pick a song up, the arrow keys to move it, and space again to drop it. Escape puts it back.' } }}
    >
      {/* The strategy moves songs between fixed places, so the line stays put while they pass it */}
      <SortableContext items={ids} strategy={strategy}>
        <ol className="explorer-ranking" {...swipe}>
          {ids.map((id, i) => {
            const song = songById.get(id);
            if (!song) return null;
            return (
              <React.Fragment key={id}>
                {i === TEN && underTen && <li className="explorer-under-ten" key="under">{underTen}</li>}
                {i === TEN && <li className="explorer-line" key="line"><span>Your ten are above this line</span></li>}
                <RankedSong song={song} locked={locked} held={held.has(id)} canLock={canLock} getNewIndex={getNewIndex} onLock={onLock} onRemove={onRemove} onMoreFor={onMoreFor} />
              </React.Fragment>
            );
          })}
        </ol>
      </SortableContext>
    </DndContext>
  );
};
