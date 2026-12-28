import React from 'react';
import type { Song } from '../types';
import { SongSpotify } from './SongSpotify';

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
 * A song's title and artist in a list. Tapping them opens the row, which shows the whole title and the ways to hear
 * or save the song on Spotify. The row needs `flex-wrap: wrap` (the `song-row` class), so those get a line of their own under everything else.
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
    {open && <div className="song-row-more"><SongSpotify song={song} missing={<p className="text-xs">No Spotify link for this one.</p>} /></div>}
  </>
);
