import React, { memo, useMemo } from 'react';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent, type Modifier } from '@dnd-kit/core';
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Song } from '../types';
import { TEN } from '../utils/explorerList';
import { SongArtwork } from './SongArtwork';
import { Icon } from './icons/Icon';

interface Props {
  ids: string[];
  songById: Map<string, Song>;
  locked: boolean;
  onMove: (id: string, rank: number) => void;
  onRemove: (id: string) => void;
  /** Opens the Move popup for a song */
  onMoreFor: (id: string) => void;
  /** Goes right under number 10, when the list runs past it */
  underTen?: React.ReactNode;
}

const upAndDownOnly: Modifier = ({ transform }) => ({ ...transform, x: 0, scaleX: 1, scaleY: 1 });

const RankedSong = memo<{ song: Song; locked: boolean; onRemove: (id: string) => void; onMoreFor: (id: string) => void }>(({ song, locked, onRemove, onMoreFor }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, newIndex } = useSortable({ id: song.id, disabled: locked });
  // Where it would land if dropped now, so the numbers and the ten stay right during a drag
  const rank = newIndex + 1;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`explorer-ranked${rank <= TEN ? ' is-in' : ''}${isDragging ? ' is-dragging' : ''}`}
    >
      {!locked && (
        <button type="button" ref={setActivatorNodeRef} className="explorer-handle" {...attributes} {...listeners} aria-label={`Drag ${song.title}, number ${rank}`}>
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      )}
      <span className="explorer-rank">{rank}</span>
      <SongArtwork song={song} className="w-10 h-10 rounded" />
      <span className="explorer-song-text">
        <span className="explorer-song-title">{song.title}</span>
        <span className="explorer-song-artist">{song.artist}</span>
      </span>
      {!locked && (
        <>
          <button type="button" className="explorer-icon-button" onClick={() => onMoreFor(song.id)} aria-label={`Move ${song.title}`} title="Move">
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M7 16V4M7 4L3.5 7.5M7 4l3.5 3.5M13 4v12M13 16l-3.5-3.5M13 16l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <button type="button" className="explorer-icon-button is-cut" onClick={() => onRemove(song.id)} aria-label={`Take ${song.title} out of my list`} title="Take out">
            <Icon name="close" />
          </button>
        </>
      )}
    </li>
  );
});

/** The ranked list, with a line under number 10. Songs drag by their handle only, so scrolling never moves one. */
export const ExplorerRanking: React.FC<Props> = ({ ids, songById, locked, onMove, onRemove, onMoreFor, underTen }) => {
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
      {/* rectSortingStrategy moves songs between fixed places, so the line stays put while they pass it */}
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <ol className="explorer-ranking">
          {ids.map((id, i) => {
            const song = songById.get(id);
            if (!song) return null;
            return (
              <React.Fragment key={id}>
                {i === TEN && underTen && <li className="explorer-under-ten" key="under">{underTen}</li>}
                {i === TEN && <li className="explorer-line" key="line"><span>Your ten are above this line</span></li>}
                <RankedSong song={song} locked={locked} onRemove={onRemove} onMoreFor={onMoreFor} />
              </React.Fragment>
            );
          })}
        </ol>
      </SortableContext>
    </DndContext>
  );
};
