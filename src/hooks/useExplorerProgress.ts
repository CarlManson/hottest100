import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { readGuestDuels, readGuestHeard, writeGuestDuels, writeGuestHeard } from '../utils/explorerGuest';
import type { Duel } from '../utils/faceOff';
import { fetchAllRows } from '../utils/fetchAllRows';

// These tables aren't in the generated types (supabase-add-explorer-games.sql)
type DbError = { code?: string; message: string } | null;
type HeardRow = { song_id: string };
type DuelRow = { id: string; winner_id: string; loser_id: string; draw: boolean; counts: boolean };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = (name: 'explorer_heard' | 'explorer_duels') => supabase.from(name as never) as any;

const loadHeard = () => fetchAllRows<HeardRow>((from, to) => table('explorer_heard').select('song_id').order('song_id').range(from, to));
const loadDuels = () => fetchAllRows<DuelRow>((from, to) =>
  table('explorer_duels').select('id, winner_id, loser_id, draw, counts').order('created_at').order('id').range(from, to));

/** Each write is safe to repeat, so one that failed part way can simply be sent again */
type Write = () => PromiseLike<{ error: DbError }>;

/**
 * What this login has heard, and its face-off results. Changes show straight away and are saved one after
 * another in the background; if the connection drops they wait and go again. Without a login they're kept in
 * this browser instead (explorerGuest.ts).
 */
export function useExplorerProgress() {
  const { userId } = useAuth();
  const [available, setAvailable] = useState(false);
  const [heard, setHeard] = useState<ReadonlySet<string>>(new Set());
  const [duels, setDuels] = useState<Duel[]>([]);
  const [unsaved, setUnsaved] = useState(false);

  const queue = useRef<Write[]>([]);
  const sending = useRef(false);

  const send = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (queue.current.length > 0) {
        let error: DbError;
        try {
          ({ error } = await queue.current[0]());
        } catch (e) {
          error = { message: (e as Error).message };
        }
        // An error with a code came from the database, which would only refuse it again
        if (error && !error.code) {
          setUnsaved(true);
          return;
        }
        if (error) console.error('Error saving Explorer progress:', error);
        queue.current.shift();
      }
      setUnsaved(false);
    } finally {
      sending.current = false;
    }
  }, []);
  const write = useCallback((w: Write) => { if (!userId) return; queue.current.push(w); void send(); }, [send, userId]);

  const load = useCallback(async () => {
    if (!userId) {
      setHeard(new Set(readGuestHeard()));
      setDuels(readGuestDuels());
      setAvailable(true);
      return;
    }
    const [h, d] = await Promise.all([loadHeard(), loadDuels()]);
    // Not there yet (or no connection): Listen through and Face-off stay hidden
    if (h.error || d.error) return;
    // Something here is still on its way to the database, so what came back is already old
    if (queue.current.length > 0) return;
    setHeard(new Set(h.data.map((r) => r.song_id)));
    setDuels(d.data.map((r) => ({ id: r.id, winner: r.winner_id, loser: r.loser_id, draw: r.draw, counts: r.counts })));
    setAvailable(true);
  }, [userId]);

  // `available` waits for the load, so an empty start never overwrites what's kept
  useEffect(() => { if (!userId && available) writeGuestHeard(heard); }, [userId, available, heard]);
  useEffect(() => { if (!userId && available) writeGuestDuels(duels); }, [userId, available, duels]);

  useEffect(() => {
    queue.current = [];
    setAvailable(false);
    void load();
    const again = () => { if (document.visibilityState === 'visible') { if (queue.current.length > 0) void send(); else void load(); } };
    document.addEventListener('visibilitychange', again);
    window.addEventListener('online', again);
    return () => {
      document.removeEventListener('visibilitychange', again);
      window.removeEventListener('online', again);
    };
  }, [userId, load, send]);

  const markHeard = useCallback((id: string) => {
    setHeard((old) => (old.has(id) ? old : new Set(old).add(id)));
    write(() => table('explorer_heard').upsert({ song_id: id }, { onConflict: 'user_id,song_id', ignoreDuplicates: true }));
  }, [write]);

  const forgetHeard = useCallback((id: string) => {
    setHeard((old) => { const next = new Set(old); next.delete(id); return next; });
    write(() => table('explorer_heard').delete().eq('song_id', id));
  }, [write]);

  const addDuel = useCallback((duel: Duel) => {
    setDuels((old) => [...old, duel]);
    // The time comes from here, so results saved late still load back in the order they happened
    const row = { id: duel.id, winner_id: duel.winner, loser_id: duel.loser, draw: duel.draw, counts: duel.counts, created_at: new Date().toISOString() };
    write(() => table('explorer_duels').upsert(row, { onConflict: 'id', ignoreDuplicates: true }));
  }, [write]);

  const removeDuel = useCallback((id: string) => {
    setDuels((old) => old.filter((d) => d.id !== id));
    write(() => table('explorer_duels').delete().eq('id', id));
  }, [write]);

  /** Results stay remembered (so those pairs don't meet again soon) but stop counting towards the order */
  const stopCounting = useCallback((which: (d: Duel) => boolean) => {
    const ids = duels.filter((d) => d.counts && which(d)).map((d) => d.id);
    if (ids.length === 0) return;
    const set = new Set(ids);
    setDuels((old) => old.map((d) => (set.has(d.id) ? { ...d, counts: false } : d)));
    // In batches, because the ids go in the web address
    for (let i = 0; i < ids.length; i += 100) {
      const batch = ids.slice(i, i + 100);
      write(() => table('explorer_duels').update({ counts: false }).in('id', batch));
    }
  }, [duels, write]);

  const forgetDuels = useCallback(() => {
    setDuels([]);
    write(() => table('explorer_duels').delete().not('id', 'is', null));
  }, [write]);

  return { available, heard, duels, unsaved, markHeard, forgetHeard, addDuel, removeDuel, stopCounting, forgetDuels };
}
export type ExplorerProgress = ReturnType<typeof useExplorerProgress>;
