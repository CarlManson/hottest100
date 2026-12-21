// Decides which push alerts to send after the countdown changes. Pure logic, no Deno or browser APIs,
// so the app's tests (vitest) cover it too. Used by supabase/functions/send-push.
//
// It mirrors the in-app alerts (src/utils/useResultNotifications.ts): a "countdown has started" alert,
// one alert every 10 songs, and "your pick is in" for each mate's own picks. What has already been
// sent is remembered in push_log by key, so any number of Admin/Host browsers can ask at once and
// each alert still goes out only once.

export interface PlanResult {
  songId: string;
  position: number;
  type: 'hottest100' | 'hottest200';
}

export interface PlanSong {
  id: string;
  title: string;
  artist: string;
}

export interface PlanMember {
  id: string;
  name: string;
  winnerSongId?: string | null;
  /** Only in hidden parties: never named in an alert that goes to everyone */
  hidden?: boolean;
  votes: { songId: string; rank: number }[];
}

export interface PushMessage {
  /** push_log key: claim it first, send only if this call claimed it */
  key: string;
  /** Everyone subscribed, or only these mates' devices */
  to: 'all' | string[];
  title: string;
  body: string;
  tag: string;
}

export interface Plan {
  /** Start from an empty log (a new season: nothing in it matches the current countdown) */
  wipeLog: boolean;
  /** Keys to record without sending anything (songs seen, or a bulk load that shouldn't alert) */
  silentKeys: string[];
  messages: PushMessage[];
}

export const ALERT_EVERY = 10;
/** More new songs than this in one go is a bulk load or a fix-up, not a live reveal */
export const MAX_NEW_PER_CALL = 3;
/** Tip bonus by finishing position, same as WINNER_PICK_BONUSES in src/utils/scoring.ts */
export const WINNER_PICK_BONUSES: Readonly<Record<number, number>> = { 1: 50, 2: 20, 3: 10 };

/** "Tips that landed: Sam +50 (#1), Jo and Alex +20 (#2)", same as winnerPickLine in useResultNotifications.ts */
export function tipLine(h100: PlanResult[], members: PlanMember[]): string {
  const scorers = members.filter((m) => !m.hidden).flatMap((m) => {
    const position = m.winnerSongId ? h100.find((r) => r.songId === m.winnerSongId)?.position : undefined;
    const points = position === undefined ? 0 : WINNER_PICK_BONUSES[position] ?? 0;
    return points > 0 && position !== undefined ? [{ name: m.name, position, points }] : [];
  }).sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  if (scorers.length === 0) return 'No tips landed in the top three';
  const parts = [...new Set(scorers.map((s) => s.position))].map((position) => {
    const at = scorers.filter((s) => s.position === position);
    return `${joinNames(at.map((s) => s.name))} +${at[0].points} (#${position})`;
  });
  return `Tips that landed: ${parts.join(', ')}`;
}

export const seenKey = (r: PlanResult) => `seen:${r.type}:${r.songId}`;

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function planPush(results: PlanResult[], songs: PlanSong[], members: PlanMember[], log: Set<string>): Plan {
  const plan: Plan = { wipeLog: false, silentKeys: [], messages: [] };
  if (results.length === 0) return plan;

  // A log with seen songs, none of which are in this countdown, belongs to an earlier season
  const seenKeys = [...log].filter((k) => k.startsWith('seen:'));
  const currentSeen = new Set(results.map(seenKey));
  let known = log;
  if (seenKeys.length > 0 && !seenKeys.some((k) => currentSeen.has(k))) {
    plan.wipeLog = true;
    known = new Set();
  }

  const fresh = results.filter((r) => !known.has(seenKey(r)));
  plan.silentKeys.push(...fresh.map(seenKey));

  const byType = {
    hottest100: results.filter((r) => r.type === 'hottest100'),
    hottest200: results.filter((r) => r.type === 'hottest200'),
  };
  const batchKey = (type: string, list: PlanResult[]) =>
    `batch:${type}:${Math.floor(list.length / ALERT_EVERY) * ALERT_EVERY}`;

  // First call ever, or a bulk load: remember everything, alert nothing
  if (fresh.length > MAX_NEW_PER_CALL) {
    plan.silentKeys.push('start');
    for (const [type, list] of Object.entries(byType)) {
      if (list.length >= ALERT_EVERY) plan.silentKeys.push(batchKey(type, list));
    }
    return plan;
  }
  if (fresh.length === 0) return plan;

  const songLine = (r: PlanResult) => {
    const song = songs.find((s) => s.id === r.songId);
    return song ? `#${r.position} ${song.title} - ${song.artist}` : null;
  };

  if (!known.has('start')) {
    plan.messages.push({
      key: 'start',
      to: 'all',
      title: 'The countdown has started',
      body: 'Songs are coming in. Come and watch the leaderboard move.',
      tag: 'countdown-start',
    });
  }

  for (const r of fresh) {
    const line = songLine(r);
    if (!line) continue;
    for (const member of members) {
      const vote = member.votes.find((v) => v.songId === r.songId);
      if (!vote) continue;
      plan.messages.push({
        key: `pick:${r.type}:${r.songId}:${member.id}`,
        to: [member.id],
        title: `Your pick is in at #${r.position}!`,
        body: `${line}\nYou had it at #${vote.rank}.`,
        tag: `pick-${r.songId}`,
      });
    }
  }

  for (const [type, list] of Object.entries(byType) as [PlanResult['type'], PlanResult[]][]) {
    if (list.length < ALERT_EVERY || !fresh.some((r) => r.type === type)) continue;
    const key = batchKey(type, list);
    if (known.has(key)) continue;
    const batch = [...list].sort((a, b) => a.position - b.position).slice(0, ALERT_EVERY);
    const lines = batch.map(songLine).filter((l): l is string => l !== null);
    if (lines.length === 0) continue;
    if (type === 'hottest100' && batch.some((r) => r.position === 1) && members.some((m) => m.winnerSongId && !m.hidden)) {
      lines.push(tipLine(list, members));
    }
    const newest = batch[0].position;
    const oldest = batch[batch.length - 1].position;
    plan.messages.push({
      key,
      to: 'all',
      title: `Songs #${oldest} to #${newest} are in`,
      body: lines.join('\n'),
      tag: `results-${newest}`,
    });
  }

  return plan;
}
