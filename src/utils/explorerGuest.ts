import { addSongs, EMPTY_LIST, type ExplorerList } from './explorerList';
import type { Duel } from './faceOff';

/**
 * Explorer without a login: the list, what's been heard and the Face-off results live in this browser only.
 * They move to the account the next time someone logs in here (useGuestCarry).
 */
const KEYS = { list: 'hottest100_explorer_list', heard: 'hottest100_explorer_heard', duels: 'hottest100_explorer_duels' };

const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
/** False when the browser won't keep it (private browsing, storage full) */
const write = (key: string, value: unknown): boolean => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
const ids = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

export const readGuestList = (): ExplorerList => {
  const saved = read(KEYS.list) as Partial<ExplorerList> | null;
  return saved ? { songs: ids(saved.songs), cut: ids(saved.cut), locked: ids(saved.locked) } : EMPTY_LIST;
};
export const writeGuestList = (list: ExplorerList) => write(KEYS.list, list);
export const readGuestHeard = () => ids(read(KEYS.heard));
export const writeGuestHeard = (heard: ReadonlySet<string>) => write(KEYS.heard, [...heard]);
export const readGuestDuels = (): Duel[] => {
  const saved = read(KEYS.duels);
  return Array.isArray(saved) ? saved.filter((d): d is Duel => typeof d?.id === 'string' && typeof d.winner === 'string' && typeof d.loser === 'string') : [];
};
export const writeGuestDuels = (duels: Duel[]) => write(KEYS.duels, duels);

export const forgetGuest = (part: keyof typeof KEYS) => { try { localStorage.removeItem(KEYS[part]); } catch { /* private browsing */ } };
export const hasGuestData = () => { try { return Object.values(KEYS).some((key) => localStorage.getItem(key) !== null); } catch { return false; } };

/** The account's list once this browser's is added: as it is if the account has none, otherwise new songs go to the bottom. Songs rejected here stay rejected unless the account has saved them */
export function joinLists(account: ExplorerList, guest: ExplorerList): ExplorerList {
  if (account.songs.length + account.cut.length === 0) return guest;
  const joined = addSongs(account, guest.songs);
  const have = new Set([...joined.songs, ...joined.cut]);
  const rejected = guest.cut.filter((id) => !have.has(id));
  return rejected.length === 0 ? joined : { ...joined, cut: [...rejected, ...joined.cut] };
}

// Set while there are Face-off picks the list's order doesn't show yet, in case the page is closed before it does
const WAITING_KEY = 'hottest100_faceoff_waiting';
const owner = (userId: string | null) => userId ?? 'guest';
export const setWaiting = (userId: string | null, waiting: boolean) => {
  try {
    if (waiting) localStorage.setItem(WAITING_KEY, owner(userId)); else localStorage.removeItem(WAITING_KEY);
  } catch { /* private browsing */ }
};
export const isWaiting = (userId: string | null) => { try { return localStorage.getItem(WAITING_KEY) === owner(userId); } catch { return false; } };
