import React from 'react';
import type { Song } from '../types';
import { SongLink } from './SongLink';

interface Props {
  song: Song;
  open: boolean;
  onToggle: () => void;
  className?: string;
  titleClassName?: string;
  artistClassName?: string;
  /** After the artist */
  note?: string;
}

/**
 * A song's title and artist in a list. Tapping them opens the row, which shows the whole title and a link to hear the
 * song. The row needs `flex-wrap: wrap` (the `song-row` class), so the link gets a line of its own under everything else.
 */
export const SongRowText: React.FC<Props> = ({ song, open, onToggle, className = '', titleClassName = '', artistClassName = '', note }) => (
  <>
    <button type="button" className={`song-row-text ${className}`} aria-expanded={open} onClick={onToggle}>
      <span className={`song-row-title ${titleClassName}`}>{song.title}</span>
      <span className={`song-row-artist ${artistClassName}`}>
        <span>{song.artist}{note && ` · ${note}`}</span>
        {song.isAustralian && !note && <span className="aus-tag">AUS</span>}
      </span>
    </button>
    {open && <div className="song-row-more"><SongLink song={song} button missing={<p className="text-xs">No Spotify link for this one.</p>} /></div>}
  </>
);
