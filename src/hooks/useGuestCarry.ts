import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { forgetGuest, hasGuestData, isWaiting, joinLists, readGuestDuels, readGuestHeard, readGuestList, setWaiting } from '../utils/explorerGuest';
import { locksOf, sameIds, sameList } from '../utils/explorerList';
import { readRow, saveRow } from './useExplorerList';

/** Adds the list to the account's own. Returns how many songs it brought, or null if it couldn't be saved */
async function carryList(known: ReadonlySet<string>): Promise<number | null> {
  const kept = readGuestList();
  const guest = { songs: kept.songs.filter((id) => known.has(id)), cut: kept.cut.filter((id) => known.has(id)), locked: locksOf(kept).filter((id) => known.has(id)) };
  // More than one go, in case another device saves in between
  for (let tries = 0; tries < 3; tries++) {
    const { data: row, error } = await readRow();
    if (error) return null;
    const account = { songs: row?.song_ids ?? [], cut: row?.cut_ids ?? [], locked: row?.locked_ids ?? [] };
    const next = joinLists(account, guest);
    const added = next.songs.filter((id) => !account.songs.includes(id)).length;
    if (sameList(next, account)) return added;
    const { data, error: saveError } = await saveRow(next, row?.version ?? 0);
    if (saveError || !data) return null;
    if (data.saved || (sameIds(data.songs, next.songs) && sameIds(data.cut, next.cut))) return added;
  }
  return null;
}

/** Sends rows in batches. False only for a lost connection, which is worth another go next time */
async function sendRows(table: 'explorer_heard' | 'explorer_duels', rows: object[], onConflict: string): Promise<boolean> {
  for (let i = 0; i < rows.length; i += 500) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from(table as never) as any).upsert(rows.slice(i, i + 500), { onConflict, ignoreDuplicates: true });
    if (error && !error.code) return false;
    if (error) console.error('Error moving Explorer progress to the account:', error);
  }
  return true;
}

async function carry(userId: string, known: ReadonlySet<string>): Promise<number> {
  const added = await carryList(known);
  // Not saved (no connection, or the countdown has locked it): it all stays in the browser
  if (added === null) return 0;
  // Each part goes from the browser as soon as it's safe, so a second go can't bring back songs cut since
  forgetGuest('list');
  if (await sendRows('explorer_heard', readGuestHeard().filter((id) => known.has(id)).map((song_id) => ({ song_id })), 'user_id,song_id')) forgetGuest('heard');
  // A moment apart, so they load back in the order they happened
  const start = Date.now();
  const duels = readGuestDuels().filter((d) => known.has(d.winner) && known.has(d.loser));
  const rows = duels.map((d, i) => ({
    id: d.id, winner_id: d.winner, loser_id: d.loser, draw: d.draw, counts: d.counts, created_at: new Date(start - duels.length + i).toISOString(),
  }));
  if (await sendRows('explorer_duels', rows, 'id')) forgetGuest('duels');
  if (isWaiting(null)) setWaiting(userId, true);
  return added;
}

/**
 * When someone logs in on a browser that has an Explorer list from before they logged in, moves it to their
 * account. `ready` is false while that's happening, so Explorer opens on the finished list.
 */
export function useGuestCarry(songs: { id: string }[], explorerAvailable: boolean | null): { ready: boolean; carried: number } {
  const { userId, isSignedIn, refreshAccess } = useAuth();
  const [done, setDone] = useState<{ userId: string; carried: number } | null>(null);
  const due = isSignedIn && !!userId && done?.userId !== userId;
  const canStart = due && explorerAvailable === true && songs.length > 0;

  useEffect(() => {
    if (!canStart || !userId) return;
    let stale = false;
    const finish = (carried: number) => { if (!stale) setDone({ userId, carried }); };
    if (!hasGuestData()) { finish(0); return; }
    carry(userId, new Set(songs.map((s) => s.id)))
      .then((carried) => {
        finish(carried);
        // A saved list can hold a spot on a limited join link for longer
        if (carried > 0) void refreshAccess();
      })
      .catch((e) => { console.error('Error moving the Explorer list to the account:', e); finish(0); });
    return () => { stale = true; };
    // Once per login: later song changes don't start it again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canStart, userId]);

  return { ready: !due || (songs.length === 0), carried: done && done.userId === userId ? done.carried : 0 };
}
