import { useSyncExternalStore } from 'react';

/**
 * One shared <audio> for triple j's song preview clips, so only one clip
 * plays at a time across the whole app. Created on first play.
 */
let audio: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
let playing = false;
let progress = 0;
let heardUrl: string | null = null;
const listeners = new Set<() => void>();
const endedListeners = new Set<(url: string) => void>();
const heardListeners = new Set<(url: string) => void>();
const startedListeners = new Set<() => void>();

/** Where each clip got to before another took over, while someone's comparing them (keepPlaces). Null = not keeping */
let places: Map<string, { time: number; progress: number }> | null = null;
/** Where the clip that's loading should start */
let startAt = 0;

/** Seconds of a clip that count as having heard it */
const HEARD_AFTER = 5;

function emit() {
  listeners.forEach((l) => l());
}

function getAudio(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio();
    audio.preload = 'none';
    audio.addEventListener('loadedmetadata', () => { if (startAt > 0) audio!.currentTime = startAt; startAt = 0; });
    audio.addEventListener('playing', () => { playing = true; emit(); startedListeners.forEach((l) => l()); });
    audio.addEventListener('pause', () => { playing = false; emit(); });
    audio.addEventListener('ended', () => {
      playing = false;
      progress = 1;
      emit();
      if (currentUrl) endedListeners.forEach((l) => l(currentUrl!));
    });
    audio.addEventListener('timeupdate', () => {
      const { currentTime, duration } = audio!;
      progress = duration > 0 ? currentTime / duration : 0;
      if (currentTime >= HEARD_AFTER && currentUrl && heardUrl !== currentUrl) {
        heardUrl = currentUrl;
        heardListeners.forEach((l) => l(currentUrl!));
      }
      emit();
    });
    audio.addEventListener('error', () => { playing = false; emit(); });
  }
  return audio;
}

export function togglePreview(url: string) {
  const a = getAudio();
  if (currentUrl === url && playing) {
    a.pause();
    return;
  }
  playPreview(url);
}

/** Plays a clip, from the start unless it was paused part way (or, with keepPlaces, another clip took over from it) */
export function playPreview(url: string) {
  const a = getAudio();
  if (currentUrl !== url) {
    // One that hasn't loaded yet is still waiting to start at its old place
    const time = startAt || a.currentTime;
    if (currentUrl && places) {
      if (a.ended) places.delete(currentUrl);
      else if (time > 0) places.set(currentUrl, { time, progress });
    }
    const place = places?.get(url);
    startAt = place?.time ?? 0;
    a.src = url;
    currentUrl = url;
    progress = place?.progress ?? 0;
    heardUrl = null;
  }
  playing = true; // show the pause button straight away while it loads
  emit();
  a.play().catch(() => { playing = false; emit(); });
}

export function stopPreview() {
  audio?.pause();
}

/** From now on, switching between clips picks each one up where it left off. Returns the clean-up, which forgets them. */
export function keepPlaces() {
  const mine = new Map<string, { time: number; progress: number }>();
  places = mine;
  return () => { if (places === mine) places = null; };
}

/** Runs whenever a clip starts playing. Returns the clean-up. */
export function onPreviewStarted(listener: () => void) {
  startedListeners.add(listener);
  return () => { startedListeners.delete(listener); };
}

/** Runs when a clip plays right to the end. Returns the clean-up. */
export function onPreviewEnded(listener: (url: string) => void) {
  endedListeners.add(listener);
  return () => { endedListeners.delete(listener); };
}

/** Runs once a clip has played long enough to count as heard. Returns the clean-up. */
export function onPreviewHeard(listener: (url: string) => void) {
  heardListeners.add(listener);
  return () => { heardListeners.delete(listener); };
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** True while this url is the clip that's playing (or loading to play). */
export function usePreviewPlaying(url?: string): boolean {
  return useSyncExternalStore(subscribe, () => !!url && currentUrl === url && playing, () => false);
}

/** How far through this url's clip it is, from 0 to 1 */
export function usePreviewProgress(url?: string): number {
  return useSyncExternalStore(subscribe, () => (!url ? 0 : currentUrl === url ? progress : places?.get(url)?.progress ?? 0), () => 0);
}
