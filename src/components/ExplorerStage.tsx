import React, { useEffect, useRef, useState } from 'react';
import { useBackGuard } from '../hooks/useBackGuard';
import type { Song } from '../types';
import { stopPreview, togglePreview, usePreviewPlaying, usePreviewProgress } from '../utils/previewPlayer';
import { splitSongTitle } from '../utils/songTitle';
import { Icon } from './icons/Icon';
import { SongLink } from './SongLink';

interface StageProps {
  title: string;
  /** e.g. "312 to go" */
  status?: React.ReactNode;
  autoPlay?: [boolean, (on: boolean) => void];
  unsaved?: boolean;
  /** Arrow keys, on a computer */
  keys?: Partial<Record<'ArrowLeft' | 'ArrowRight' | 'ArrowDown' | 'Backspace', () => void>>;
  /** The phone took a swipe from the side of the screen as "back". Returns whether it was used */
  onEdgeSwipe?: (side: 'left' | 'right') => boolean;
  className?: string;
  /** Drawn behind everything */
  backdrop?: React.ReactNode;
  /** Covers the stage, which can't be used until it goes */
  cover?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}

/** The full-screen dark stage that Listen through and Face-off play on */
export const ExplorerStage: React.FC<StageProps> = ({ title, status, autoPlay, unsaved, keys, onEdgeSwipe, className, backdrop, cover, onClose, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const { asking, onBack } = useBackGuard(() => ref.current?.close(), onEdgeSwipe);
  useEffect(() => {
    const dialog = ref.current;
    // Otherwise Android closes the dialog on back, before useBackGuard hears about it
    dialog?.setAttribute('closedby', 'none');
    if (!dialog?.open) dialog?.showModal();
    const page = document.documentElement.style;
    page.overflow = 'hidden';
    page.overscrollBehaviorX = 'none';
    return () => { page.overflow = ''; page.overscrollBehaviorX = ''; stopPreview(); };
  }, []);

  // On the window, because focus is lost each time an answer swaps the buttons for the next song's
  const keysRef = useRef(keys);
  useEffect(() => { keysRef.current = keys; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A popup over the stage has the keys to itself
      if (document.querySelector('.explorer-sheet[open]')) return;
      if (e.key === 'Escape') { e.preventDefault(); ref.current?.close(); return; }
      const run = keysRef.current?.[e.key as keyof NonNullable<StageProps['keys']>];
      // Not while a key is held down, or one long press would answer several
      if (!run || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <dialog
      ref={ref}
      className={`explorer-stage${className ? ` ${className}` : ''}`}
      aria-labelledby="explorer-stage-title"
      onCancel={(e) => { e.preventDefault(); onBack(); }}
      onClose={onClose}
    >
      {backdrop}
      <div className="explorer-stage-body" inert={!!cover}>
        <header className="explorer-stage-header">
          <div className="explorer-stage-heading">
            <h3 id="explorer-stage-title">{title}</h3>
            {status && <p role="status">{status}</p>}
          </div>
          {autoPlay && (
            <button type="button" className="explorer-stage-sound" aria-pressed={autoPlay[0]} onClick={() => autoPlay[1](!autoPlay[0])}>
              Autoplay {autoPlay[0] ? 'on' : 'off'}
            </button>
          )}
          <button type="button" className="explorer-icon-button" aria-label="Close" onClick={() => ref.current?.close()}><Icon name="close" /></button>
        </header>
        {unsaved && <p className="explorer-error" role="alert">Not saved yet. Your answers will save when you're back online.</p>}
        {children}
      </div>
      {cover}
      {asking && <p className="explorer-stage-asking" role="status">Go back again to close</p>}
    </dialog>
  );
};

/** Big album art that adds the song when tapped, with a play button and a Spotify link in its corners, and how far through the clip it is */
export const StageArt: React.FC<{ song: Song; onAdd: () => void }> = ({ song, onAdd }) => {
  const playing = usePreviewPlaying(song.previewUrl);
  const progress = usePreviewProgress(song.previewUrl);
  const [broken, setBroken] = useState(false);
  return (
    <div className="explorer-art">
      <button type="button" className="explorer-art-add" aria-label={`Add ${song.title} to my list`} onClick={onAdd}>
        {song.thumbnail && !broken
          ? <img src={song.thumbnail} alt="" draggable={false} onError={() => setBroken(true)} />
          : <span className="explorer-art-blank"><Icon name="music" /></span>}
      </button>
      <SongLink song={song} />
      {song.previewUrl && (
        <>
          <button type="button" className="explorer-art-play" aria-label={`${playing ? 'Pause' : 'Play'} ${song.title}`} onClick={() => togglePreview(song.previewUrl!)}>
            <Icon name={playing ? 'pause' : 'play'} />
          </button>
          <span className="explorer-art-progress" aria-hidden="true"><span style={{ transform: `scaleX(${progress})` }} /></span>
        </>
      )}
    </div>
  );
};

export const StageSongText: React.FC<{ song: Song }> = ({ song }) => {
  const { main, extra } = splitSongTitle(song.title);
  return (
    <div className="explorer-stage-song">
      <p className="explorer-stage-song-title">{main}{extra && <small>{song.title.slice(main.length)}</small>}</p>
      <p className="explorer-stage-song-artist">{song.artist}{song.isAustralian && <span className="explorer-aus">AUS</span>}</p>
    </div>
  );
};
