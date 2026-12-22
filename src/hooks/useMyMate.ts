import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '../context/AuthContext';
import type { FamilyMember } from '../types';

// Shared with song alerts ("Which mate are you?"), so picking a mate in one place sets it everywhere
const MEMBER_KEY = 'song_alerts_member_id';
// The login the choice was made under ('' when logged out), so one person's choice isn't carried over to another login
const CHOSEN_BY_KEY = 'my_mate_chosen_by';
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
  const { userId } = useAuth();
  const memberId = useSyncExternalStore(subscribe, read, () => null);
  const setMemberId = useCallback((id: string | null) => {
    try {
      if (id === null) localStorage.removeItem(MEMBER_KEY);
      else localStorage.setItem(MEMBER_KEY, id);
      localStorage.setItem(CHOSEN_BY_KEY, userId ?? '');
    } catch {
      // Storage unavailable (private mode etc.): the choice just won't stick
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [userId]);
  return [memberId, setMemberId];
}

const chosenBy = () => {
  try {
    return localStorage.getItem(CHOSEN_BY_KEY);
  } catch {
    return null;
  }
};

const forgetChooser = () => {
  try {
    localStorage.removeItem(CHOSEN_BY_KEY);
  } catch {
    // Storage unavailable: nothing was saved
  }
};

/**
 * Keeps "you" in step with the login. A player is their own mate until they pick otherwise. A mate chosen on
 * this browser before logging in, or under another login, only carries over if this login added them.
 * Call once, from the app shell.
 */
export function useMyMateForLogin(familyMembers: FamilyMember[]) {
  const { userId } = useAuth();
  const [memberId, setMemberId] = useMyMate();
  useEffect(() => {
    if (!userId) return;
    const own = familyMembers.find((m) => m.userId === userId);
    // Chosen under this login, including choosing nobody
    if (chosenBy() === userId) return;
    if (own) {
      setMemberId(own.id);
      return;
    }
    if (!memberId) return;
    // Not loaded yet (or hidden from this login): decide once they turn up
    const chosen = familyMembers.find((m) => m.id === memberId);
    if (!chosen) return;
    if (chosen.ownerId === userId) {
      setMemberId(chosen.id);
      return;
    }
    setMemberId(null);
    // Nobody chose this, so a player who adds themselves later still becomes "you"
    forgetChooser();
  }, [userId, memberId, familyMembers, setMemberId]);
}
