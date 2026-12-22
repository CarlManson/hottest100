import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '../context/AuthContext';
import type { FamilyMember } from '../types';
import type { Role } from '../utils/auth';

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

/** The one mate a login added, which is taken to be the person logged in. The Host login is shared, so it never counts. */
const onlyMateOf = (familyMembers: FamilyMember[], userId: string | null, role: Role | null) => {
  if (!userId || role === 'host') return undefined;
  const added = familyMembers.filter((m) => m.ownerId === userId);
  return added.length === 1 ? added[0] : undefined;
};

/**
 * True when it's clear who this is, because the login has added exactly one mate, so there's no need to ask.
 * Logins with several mates (or none), the shared Host login and visitors still get asked.
 */
export function useKnowsMyMate(familyMembers: FamilyMember[]): boolean {
  const { userId, role } = useAuth();
  return !!onlyMateOf(familyMembers, userId, role);
}

/**
 * Keeps "you" in step with the login. A login that added one mate is that mate (the Admin can tick "This is
 * me" on another). With several, a player starts as their own mate until they pick otherwise. For anyone else, a mate chosen on this browser before
 * logging in, or under another login, only carries over if this login added them.
 * Call once, from the app shell.
 */
export function useMyMateForLogin(familyMembers: FamilyMember[]) {
  const { userId, role } = useAuth();
  const [memberId, setMemberId] = useMyMate();
  useEffect(() => {
    if (!userId) return;
    // Set for them rather than chosen, so it's worked out again if they add or remove mates
    const setForThem = (id: string | null) => {
      if (memberId !== id) setMemberId(id);
      forgetChooser();
    };
    const only = onlyMateOf(familyMembers, userId, role);
    // Chosen under this login, including choosing nobody. A player with one mate can't be anyone else.
    if (chosenBy() === userId && !(only && role === 'player')) return;
    if (only) {
      setForThem(only.id);
      return;
    }
    const own = familyMembers.find((m) => m.userId === userId);
    if (own) {
      setForThem(own.id);
      return;
    }
    if (!memberId) return;
    // Not loaded yet (or hidden from this login): decide once they turn up
    const chosen = familyMembers.find((m) => m.id === memberId);
    if (chosen) setForThem(chosen.ownerId === userId ? chosen.id : null);
  }, [userId, role, memberId, familyMembers, setMemberId]);
}
