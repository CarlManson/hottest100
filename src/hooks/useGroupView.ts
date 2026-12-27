import { useCallback, useSyncExternalStore } from 'react';
import { useApp } from '../context/AppContext';
import { findGroups, groupSlug, membersInGroups, parseGroupKeys } from '../utils/groups';
import type { Group } from '../types';

const STORAGE_KEY = 'hottest100_group';
const CHANGE_EVENT = 'hottest100_group_change';

// The selection is kept as one comma-separated string of party slugs ("" = All members), the same
// shape as the ?group= link, so the snapshot stays a stable primitive for useSyncExternalStore
const readInitial = (): string => {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('group');
    if (fromUrl !== null) return parseGroupKeys(fromUrl).join(',');
    return parseGroupKeys(localStorage.getItem(STORAGE_KEY)).join(',');
  } catch {
    return '';
  }
};

let selectedKey: string = readInitial();

const subscribe = (callback: () => void) => {
  window.addEventListener(CHANGE_EVENT, callback);
  return () => window.removeEventListener(CHANGE_EVENT, callback);
};

const setSelectedKeys = (keys: string[]) => {
  const key = parseGroupKeys(keys.join(',')).join(',');
  selectedKey = key;
  try {
    if (key) localStorage.setItem(STORAGE_KEY, key);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: selection still applies for this visit
  }
  // Keep the link shareable (TV screens read ?group= on load)
  const url = new URL(window.location.href);
  if (key) url.searchParams.set('group', key);
  else url.searchParams.delete('group');
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
};

/**
 * The parties being viewed (none = "All members") and the members to show: anyone in any of them.
 * Shared across components so the home page, breakdown modal and TV stay in sync.
 */
export function useGroupView() {
  const { groups, groupsAvailable, familyMembers, loading } = useApp();
  const key = useSyncExternalStore(subscribe, () => selectedKey);

  // A group with none of this season's members has nothing to show
  const memberIds = new Set(familyMembers.map(m => m.id));
  const activeGroups = groupsAvailable ? groups.filter(g => g.memberIds.some(id => memberIds.has(id))) : [];

  // Stale or unknown keys are ignored; if none are left, everyone shows
  const selectedGroups = findGroups(activeGroups, parseGroupKeys(key));
  // The one party picked, or null for everyone or several parties
  const selectedGroup = selectedGroups.length === 1 ? selectedGroups[0] : null;
  const visibleMembers = membersInGroups(familyMembers, selectedGroups);
  // A link or Cast asked for parties this screen can't show (hidden, deleted or empty). TV mode shows
  // nobody then, rather than everyone, and says so once loading is done.
  const partyMissing = selectedGroups.length === 0 && key !== '' && new URLSearchParams(window.location.search).has('group');
  const partyUnavailable = partyMissing && !loading;
  // For links and Cast: "work,family", or null for everyone
  const groupKey = selectedGroups.length ? selectedGroups.map(g => groupSlug(g.name)).join(',') : null;

  /** Shows just this party (null = All members) */
  const selectGroup = useCallback((group: Group | null) => {
    setSelectedKeys(group ? [groupSlug(group.name)] : []);
  }, []);

  /**
   * Adds or removes a party from the ones shown. "All members" counts as every party ticked:
   * unticking one from it shows the rest, and ticking the last one goes back to All members (with two or more parties).
   */
  const toggleGroup = (group: Group) => {
    const slug = groupSlug(group.name);
    const all = activeGroups.map(g => groupSlug(g.name));
    const many = all.length > 1;
    const current = selectedGroups.length || !many ? selectedGroups.map(g => groupSlug(g.name)) : all;
    const next = current.includes(slug) ? current.filter(k => k !== slug) : [...current, slug];
    setSelectedKeys(many && all.every(k => next.includes(k)) ? [] : next);
  };

  return { groups: activeGroups, selectedGroups, selectedGroup, selectGroup, toggleGroup, visibleMembers, groupKey, partyMissing, partyUnavailable };
}
