import React, { useEffect, useRef } from 'react';
import { useSpotifyTrack } from '../hooks/useSpotifyTrack';
import type { Song } from '../types';
import { onPreviewStarted } from '../utils/previewPlayer';
import { canSaveInPlayer, pauseSpotify, setSpotifyPlayer, spotifyPlayerUrl, stopClipForSpotify, useSpotifyPlayer } from '../utils/spotifyPlayer';
import { SongLink } from './SongLink';

/** Spotify's own player for one song. It and our clips stop each other */
const SpotifyPlayer: React.FC<{ song: Song; track: string }> = ({ song, track }) => {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const stopListening = stopClipForSpotify();
    const stopPausing = onPreviewStarted(() => pauseSpotify(frame.current));
    return () => { stopListening(); stopPausing(); };
  }, []);
  return (
    <div className="song-spotify__player">
      <iframe key={track} ref={frame} src={spotifyPlayerUrl(track)} title={`${song.title} on Spotify`} height="80" allow="autoplay; clipboard-write; encrypted-media" />
      <p className="song-spotify__hint">Tap the + to save it to your Liked Songs. If you're not logged in to Spotify in this browser, it opens Spotify instead.</p>
    </div>
  );
};

/**
 * The Spotify part of a song's open row or popup: a player that can save it to Liked Songs, or
 * the link where the player can't show or they've hidden it (the player has its own link)
 */
export const SongSpotify: React.FC<{
  song: Song;
  /** Shown when there's no Spotify link for the song */
  missing?: React.ReactNode;
  /** Goes above it, only when there is one */
  intro?: React.ReactNode;
}> = ({ song, missing, intro }) => {
  const track = useSpotifyTrack(song);
  const on = useSpotifyPlayer();
  if (!track || !canSaveInPlayer()) return <>{track && intro}<SongLink song={song} button missing={missing} /></>;
  return (
    <>
    {intro}
    <div className="song-spotify">
      {on ? <SpotifyPlayer song={song} track={track} /> : <SongLink song={song} button />}
      <button type="button" className="song-spotify__toggle" aria-expanded={on} onClick={() => setSpotifyPlayer(!on)}>
        {on ? 'Hide player' : 'Show player'}
      </button>
    </div>
    </>
  );
};
