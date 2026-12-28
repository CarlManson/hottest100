import { useSyncExternalStore } from 'react';
import { stopPreview } from './previewPlayer';

/**
 * Spotify's own small player, whose + saves a song to Liked Songs without leaving the page. That only works for people
 * logged in to Spotify in this browser, which no website can check. For anyone else its + just opens the song on Spotify,
 * like our links do. So it shows for everyone until they hide it (remembered on the device).
 */
const PLAYER_KEY = 'hottest100_spotify_player';
const SPOTIFY = 'https://open.spotify.com';

let on = true;
try { on = localStorage.getItem(PLAYER_KEY) !== 'off'; } catch { /* storage blocked: on until they hide it */ }
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function setSpotifyPlayer(next: boolean) {
  on = next;
  try {
    if (next) localStorage.removeItem(PLAYER_KEY);
    else localStorage.setItem(PLAYER_KEY, 'off');
  } catch { /* storage blocked: still works until the page is closed */ }
  listeners.forEach((l) => l());
}

export const useSpotifyPlayer = () => useSyncExternalStore(subscribe, () => on);

/**
 * Whether logins can reach a player inside our page. Safari (so every iPhone browser) and Firefox keep them out,
 * which leaves Chrome and the browsers built on it.
 */
export const canSaveInPlayer = (userAgent = navigator.userAgent) => /\bChrome\/\d/.test(userAgent);

/** Stops our clip when Spotify's player starts, so they never play over each other. Returns the clean-up */
export function stopClipForSpotify(): () => void {
  // Updates keep coming while it plays, so only the change from paused counts: a late one mustn't stop a clip that
  // has just taken over
  let paused = true;
  const onMessage = (e: MessageEvent) => {
    if (e.origin !== SPOTIFY || e.data?.type !== 'playback_update') return;
    const nowPaused = e.data.payload?.isPaused !== false;
    if (paused && !nowPaused) stopPreview();
    paused = nowPaused;
  };
  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
}

export const spotifyPlayerUrl = (track: string) => `${SPOTIFY}/embed/track/${track}`;

/** Pauses a Spotify player, for when one of our clips starts */
export function pauseSpotify(frame: HTMLIFrameElement | null) {
  frame?.contentWindow?.postMessage({ command: 'pause' }, SPOTIFY);
}
