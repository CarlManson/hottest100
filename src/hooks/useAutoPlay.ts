import { useState } from 'react';
import { stopPreview } from '../utils/previewPlayer';

const SOUND_KEY = 'hottest100_explorer_sound';
const savedSound = () => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } };

/** Whether clips start by themselves, remembered on this device */
export function useAutoPlay() {
  const [on, setOn] = useState(savedSound);
  const change = (next: boolean) => {
    setOn(next);
    if (!next) stopPreview();
    try { localStorage.setItem(SOUND_KEY, next ? 'on' : 'off'); } catch { /* private browsing */ }
  };
  return [on, change] as const;
}
