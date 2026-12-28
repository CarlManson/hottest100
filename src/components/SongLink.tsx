import React from 'react';
import { useSpotifyTrack } from '../hooks/useSpotifyTrack';
import type { Song } from '../types';
import { stopPreview } from '../utils/previewPlayer';

interface Props {
  song: Song;
  /** A button that says what it does, instead of small text beside an artist */
  button?: boolean;
  /** Shown when triple j has no Spotify link for the song */
  missing?: React.ReactNode;
}

/** A link to hear the whole song on Spotify, for songs triple j has a link for */
export const SongLink: React.FC<Props> = ({ song, button, missing = null }) => {
  const track = useSpotifyTrack(song);
  if (track === undefined) return null;
  if (!track) return missing;
  return (
    <a
      className={`song-link${button ? ' is-button' : ''}`}
      href={`https://open.spotify.com/track/${track}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Hear all of ${song.title} on Spotify`}
      onClick={(e) => { e.stopPropagation(); stopPreview(); }}
    >
      {button ? 'Hear it all on Spotify' : 'Spotify'}
      <svg viewBox="0 0 12 12" width="0.7em" height="0.7em" aria-hidden="true"><path d="M3 9l6-6M4.5 3H9v4.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </a>
  );
};
