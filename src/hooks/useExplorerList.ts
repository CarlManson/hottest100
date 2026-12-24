import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { readGuestList, writeGuestList } from '../utils/explorerGuest';
import { EMPTY_LIST, locksOf, sameIds, sameList, type ExplorerList } from '../utils/explorerList';

// explorer_lists isn't in the generated types (supabase-add-explorer.sql)
type Row = { song_ids: string[]; cut_ids: string[]; locked_ids?: string[]; version: number };
type DbError = { code?: string; message: string } | null;
// Both are async functions because Supabase's queries can be awaited but aren't real promises (no .catch)
const readColumns = async (columns: string) =>
  (supabase.from('explorer_lists' as never) as unknown as {
    select: (columns: string) => { maybeSingle: () => Promise<{ data: Row | null; error: DbError }> };
  }).select(columns).maybeSingle();

/** Whether the database can keep locked songs yet (supabase-add-explorer-locks.sql). Known once a list has been read */
let keepsLocks = true;
export const readRow = async () => {
  if (keepsLocks) {
    const reply = await readColumns('song_ids, cut_ids, locked_ids, version');
    if (reply.error?.code !== '42703') return reply;
    keepsLocks = false;
  }
  return readColumns('song_ids, cut_ids, version');
};

type SaveReply = { saved: boolean; version: number; songs: string[]; cut: string[]; locked?: string[] };
export const saveRow = async (list: ExplorerList, version: number) =>
  (supabase.rpc as unknown as (fn: string, args: object) => Promise<{ data: SaveReply | null; error: DbError }>)(
    'save_explorer_list', { p_songs: list.songs, p_cut: list.cut, p_version: version, ...(keepsLocks && { p_locked: locksOf(list) }) });

// Whether the database has Explorer yet. Asked once per visit, and shared by the menu and Mates & Picks
let available: boolean | null = null;
let asking = false;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Always true for visitors, whose list stays in the browser. For a login, true once supabase-add-explorer.sql has been run; null while it's being checked. */
export function useExplorerAvailable(): boolean | null {
  const { isSignedIn } = useAuth();
  const value = useSyncExternalStore(subscribe, () => available, () => null);
  useEffect(() => {
    if (!isSignedIn || available !== null || asking) return;
    asking = true;
    readRow()
      // Only a missing table means it isn't there; a dropped connection shouldn't hide the page
      .then(({ error }) => { available = !(error && ['PGRST205', '42P01'].includes(error.code ?? '')); })
      .catch(() => { available = true; })
      .finally(() => { asking = false; listeners.forEach((l) => l()); });
  }, [isSignedIn]);
  return isSignedIn ? value : true;
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const SAVE_DELAY = 500;
// Enough to step all the way back through a long listen
const MAX_UNDO = 500;

/**
 * The signed-in login's own list, saved a moment after each change. Only one save runs at a time, and each
 * carries the version it was based on: if another device saved first, that copy is shown instead of being
 * overwritten. Without a login the list is kept in this browser instead (explorerGuest.ts).
 */
export function useExplorerList(onSaved?: () => void) {
  const { userId } = useAuth();
  const [list, setListState] = useState<ExplorerList>(EMPTY_LIST);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const [history, setHistory] = useState<ExplorerList[]>([]);

  const current = useRef<ExplorerList>(EMPTY_LIST);
  const version = useRef(0);
  const dirty = useRef(false);
  const saving = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const onSavedRef = useRef(onSaved);
  useEffect(() => { onSavedRef.current = onSaved; });

  const show = (next: ExplorerList) => { current.current = next; setListState(next); };

  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (saving.current || !dirty.current) return;
    saving.current = true;
    setSaveState('saving');
    let ok = false;
    try {
      while (dirty.current) {
        dirty.current = false;
        const sent = current.current;
        const { data, error } = await saveRow(sent, version.current).catch((e: Error) => ({ data: null, error: { message: e.message } as DbError }));
        if (error || !data) {
          dirty.current = true;
          console.error('Error saving Explorer list:', error);
          setSaveError(/locked/.test(error?.message ?? '') ? 'Your list is locked because the countdown has started.' : 'Not saved yet. Check your connection.');
          return;
        }
        version.current = data.version;
        // Refused, but the saved copy is what we just sent: the last reply got lost on the way back
        if (!data.saved && !(sameIds(data.songs, sent.songs) && sameIds(data.cut, sent.cut) && (!keepsLocks || sameIds(data.locked ?? [], locksOf(sent))))) {
          dirty.current = false;
          show({ songs: data.songs, cut: data.cut, locked: data.locked });
          setHistory([]);
          setNotice('Your list was changed on another device, so this shows the newer one. Your last change here wasn\'t kept.');
        }
      }
      ok = true;
      onSavedRef.current?.();
    } finally {
      saving.current = false;
      setSaveState(ok ? 'saved' : 'error');
    }
  }, []);

  const load = useCallback(async () => {
    if (!userId) {
      const kept = readGuestList();
      // Another tab may have changed it
      if (!sameList(kept, current.current)) { show(kept); setHistory([]); }
      setLoadState('ready');
      return;
    }
    const { data, error } = await readRow().catch((e: Error) => ({ data: null, error: { message: e.message } as DbError }));
    if (error) {
      console.error('Error loading Explorer list:', error);
      setLoadState((s) => (s === 'ready' ? s : 'error'));
      return;
    }
    // Something changed here while it was loading: the save sorts out which copy is newer
    if (!dirty.current && !saving.current && (data?.version ?? 0) !== version.current) {
      version.current = data?.version ?? 0;
      show(data ? { songs: data.song_ids, cut: data.cut_ids, locked: data.locked_ids } : EMPTY_LIST);
      setHistory([]);
    }
    setLoadState('ready');
  }, [userId]);

  useEffect(() => {
    version.current = 0;
    dirty.current = false;
    show(EMPTY_LIST);
    setHistory([]);
    setLoadState('loading');
    void load();
  }, [userId, load]);

  // Leaving the page saves straight away; coming back picks up changes from another device
  useEffect(() => {
    const onVisibility = () => { if (document.visibilityState === 'hidden') void save(); else if (dirty.current) void save(); else void load(); };
    const onOnline = () => void save();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      void save();
    };
  }, [save, load]);

  const put = useCallback((next: ExplorerList) => {
    show(next);
    setNotice('');
    if (!userId) {
      const kept = writeGuestList(next);
      setSaveState(kept ? 'saved' : 'error');
      if (!kept) setSaveError('Your browser isn\'t letting us keep this list. Copy it before you close the page.');
      return;
    }
    dirty.current = true;
    setSaveState('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), SAVE_DELAY);
  }, [save, userId]);

  const change = useCallback((edit: (list: ExplorerList) => ExplorerList) => {
    const before = current.current;
    const next = edit(before);
    if (next === before || sameList(next, before)) return;
    setHistory((h) => [...h.slice(1 - MAX_UNDO), before]);
    put(next);
  }, [put]);

  const undo = useCallback(() => {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    put(last);
  }, [history, put]);

  return { list, loadState, saveState, saveError, notice, change, undo, canUndo: history.length > 0, canLock: !userId || (loadState === 'ready' && keepsLocks), retrySave: save, retryLoad: load };
}
