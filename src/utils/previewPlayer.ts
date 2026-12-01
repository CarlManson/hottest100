import { useSyncExternalStore } from 'react';

/**
 * One shared <audio> for triple j's song preview clips, so only one clip
 * plays at a time across the whole app. Created on first play.
 */
let audio: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
let playing = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function getAudio(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio();
    audio.preload = 'none';
    audio.addEventListener('playing', () => { playing = true; emit(); });
    audio.addEventListener('pause', () => { playing = false; emit(); });
    audio.addEventListener('ended', () => { playing = false; emit(); });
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
  if (currentUrl !== url) {
    a.src = url;
    currentUrl = url;
  }
  playing = true; // show the pause button straight away while it loads
  emit();
  a.play().catch(() => { playing = false; emit(); });
}

export function stopPreview() {
  audio?.pause();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** True while this url is the clip that's playing (or loading to play). */
export function usePreviewPlaying(url?: string): boolean {
  return useSyncExternalStore(subscribe, () => !!url && currentUrl === url && playing, () => false);
}
