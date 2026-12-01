import React from 'react';
import type { Song } from '../types';
import { LazyImage } from './LazyImage';
import { Icon } from './icons/Icon';
import { togglePreview, usePreviewPlaying } from '../utils/previewPlayer';

interface SongArtworkProps {
  song: Song;
  /** Size and shape classes, e.g. "w-10 h-10 sm:w-12 sm:h-12 rounded". */
  className?: string;
}

/**
 * Album art with a play button for the song's preview clip (when it has one).
 * Tapping the button plays or pauses the clip and never selects the row.
 */
export const SongArtwork: React.FC<SongArtworkProps> = ({ song, className = 'w-10 h-10 rounded' }) => {
  const isPlaying = usePreviewPlaying(song.previewUrl);
  if (!song.thumbnail && !song.previewUrl) return null;

  const art = song.thumbnail ? (
    <LazyImage src={song.thumbnail} alt={`${song.title} artwork`} className={`${className} object-cover`} />
  ) : (
    <div className={`${className} bg-gray-300`} />
  );

  if (!song.previewUrl) return <div className="song-artwork flex-shrink-0">{art}</div>;

  const label = `${isPlaying ? 'Pause' : 'Play'} a preview of ${song.title}`;
  return (
    <button
      type="button"
      className="song-artwork song-preview-button relative flex-shrink-0 group"
      aria-label={label}
      title={label}
      aria-pressed={isPlaying}
      onClick={(e) => {
        e.stopPropagation();
        togglePreview(song.previewUrl!);
      }}
    >
      {art}
      <span
        className={`absolute inset-0 flex items-center justify-center rounded bg-black/40 text-white transition-opacity ${
          isPlaying ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
        }`}
      >
        <Icon name={isPlaying ? 'pause' : 'play'} size="1.1em" />
      </span>
    </button>
  );
};
