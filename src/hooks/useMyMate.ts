import { useCallback, useSyncExternalStore } from 'react';

// Shared with song alerts ("Which mate are you?"), so picking a mate in one place sets it everywhere
const MEMBER_KEY = 'song_alerts_member_id';
const CHANGE_EVENT = 'fairest100:my-mate';

const read = () => {
  try {
    return localStorage.getItem(MEMBER_KEY);
  } catch {
    return null;
  }
};

const subscribe = (onChange: () => void) => {
  const onStorage = (e: StorageEvent) => { if (e.key === MEMBER_KEY) onChange(); };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
};

/**
 * The mate using this device, picked on the device itself (trust-based, nothing is sent anywhere).
 * Used to highlight "you" on Home and for pick alerts.
 */
export function useMyMate(): [string | null, (id: string | null) => void] {
  const memberId = useSyncExternalStore(subscribe, read, () => null);
  const setMemberId = useCallback((id: string | null) => {
    try {
      if (id === null) localStorage.removeItem(MEMBER_KEY);
      else localStorage.setItem(MEMBER_KEY, id);
    } catch {
      // Storage unavailable (private mode etc.): the choice just won't stick
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return [memberId, setMemberId];
}
