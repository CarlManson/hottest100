import { useEffect, useSyncExternalStore } from 'react';
import type { Song } from '../types';
import { spotifyTrackFor } from '../utils/pasteSongs';

// Every song's Spotify track, from triple j. Fetched once, the first time a link is needed
let tracks: Record<string, string> | null = null;
let loading = false;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
function loadTracks() {
  if (tracks || loading) return;
  loading = true;
  import('../data/spotifyTracks.json')
    .then((m) => { tracks = m.default as Record<string, string>; listeners.forEach((l) => l()); })
    // Offline, say. The next link to show tries again
    .catch(() => {})
    .finally(() => { loading = false; });
}

/** The song's Spotify track id: undefined while the list loads, null when triple j has no link for it */
export function useSpotifyTrack(song: Song): string | null | undefined {
  const known = useSyncExternalStore(subscribe, () => tracks);
  useEffect(loadTracks, []);
  return known ? spotifyTrackFor(song, known) ?? null : undefined;
}
