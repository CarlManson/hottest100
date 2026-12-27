// Sends song alerts to phones that subscribed, even when Fairest 100 is closed (web push).
//
// The Admin/Host browser calls this after each change to the countdown. It reads the countdown
// itself, works out what's new (see ../_shared/pushPlan.ts) and sends each alert once, however
// many browsers call it.
//
// Setup (once):
//   1. Run supabase-add-push.sql
//   2. Nothing: the first call makes a VAPID key pair and keeps it in push_config (service role only).
//      Phones fetch the public key with { action: 'public-key' }. Supabase secrets VAPID_PUBLIC_KEY /
//      VAPID_PRIVATE_KEY / VAPID_SUBJECT override the stored pair if set.
//   3. supabase functions deploy send-push
//   4. supabase-add-countdown-reminder.sql, for the reminder an hour before the countdown. The database
//      calls { action: 'reminder' } then, with no login: it only ever sends in that window, and once.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import webpush from 'npm:web-push@3.6.7';
import { planPush, reminderFor, reminderKey, reminderMinutes, type PlanMember, type PlanResult } from '../_shared/pushPlan.ts';
import { fetchAllRows } from '../_shared/fetchAllRows.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ENV_VAPID = {
  publicKey: Deno.env.get('VAPID_PUBLIC_KEY'),
  privateKey: Deno.env.get('VAPID_PRIVATE_KEY'),
  subject: Deno.env.get('VAPID_SUBJECT'),
};

// Secrets win; otherwise the push_config row, which is made here on first use so the private key
// never leaves the server
async function vapidKeys(db: ReturnType<typeof createClient>) {
  if (ENV_VAPID.publicKey && ENV_VAPID.privateKey) {
    return { ...ENV_VAPID, subject: ENV_VAPID.subject ?? 'mailto:admin@fairest100.au' };
  }
  const read = () => db.from('push_config').select('vapid_public_key, vapid_private_key, vapid_subject').eq('id', 1).maybeSingle();
  let { data } = await read();
  if (!data) {
    const keys = webpush.generateVAPIDKeys();
    await db.from('push_config').upsert(
      { id: 1, vapid_public_key: keys.publicKey, vapid_private_key: keys.privateKey },
      { onConflict: 'id', ignoreDuplicates: true },
    );
    ({ data } = await read());
  }
  if (!data) return null;
  return { publicKey: data.vapid_public_key, privateKey: data.vapid_private_key, subject: data.vapid_subject };
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey, x-client-info',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

async function callerHasRole(req: Request): Promise<boolean> {
  const authorization = req.headers.get('Authorization');
  if (!authorization) return false;
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data, error } = await client.rpc('app_role');
  return !error && (data === 'admin' || data === 'host');
}

type Db = ReturnType<typeof createClient>;
interface Alert { title: string; body: string; tag: string }

/** Sends each phone the alerts `alertsFor` gives it, and forgets phones that have gone */
async function sendAll(db: Db, alertsFor: (memberId: string | null) => Alert[]) {
  const { data: subs, error } = await fetchAllRows((from, to) =>
    db.from('push_subscriptions').select('endpoint, p256dh, auth, member_id').order('endpoint').range(from, to));
  if (error) throw error;
  let sent = 0;
  const gone: string[] = [];
  await Promise.all(
    (subs ?? []).flatMap((s) =>
      alertsFor(s.member_id).map(async ({ title, body, tag }) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title, body, tag }),
            { TTL: 60 * 30, urgency: 'high' },
          );
          sent++;
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          // The phone unsubscribed or the browser dropped it: forget it
          if (status === 404 || status === 410) gone.push(s.endpoint);
          else console.error('Push failed', status, (error as Error).message);
        }
      }),
    ),
  );
  if (gone.length > 0) await db.from('push_subscriptions').delete().in('endpoint', gone);
  return { sent, removed: gone.length };
}

/** The reminder an hour before the countdown. Anyone can call it, so it decides for itself if it's time. */
async function sendReminder(db: Db) {
  const [dateRes, resultsRes] = await Promise.all([
    db.from('app_settings').select('value').eq('key', 'countdown_date').maybeSingle(),
    db.from('countdown_results').select('id', { count: 'exact', head: true }),
  ]);
  if (dateRes.error || resultsRes.error) return json({ error: (dateRes.error ?? resultsRes.error)!.message }, 500);
  const startsAt = typeof dateRes.data?.value === 'string' ? Date.parse(dateRes.data.value) : NaN;
  const minutes = reminderMinutes(startsAt, Date.now(), resultsRes.count ?? 0);
  if (minutes === null) return json({ sent: 0, reason: 'Not reminder time' });

  const [membersRes, votesRes] = await Promise.all([
    fetchAllRows((from, to) => db.from('family_members').select('*').order('id').range(from, to)),
    fetchAllRows((from, to) => db.from('votes').select('family_member_id, song_id').order('id').range(from, to)),
  ]);
  if (membersRes.error || votesRes.error) return json({ error: ((membersRes.error ?? votesRes.error) as Error).message }, 500);
  const members = membersRes.data!.map((m) => ({
    id: m.id,
    name: m.name,
    winnerSongId: m.winner_song_id ?? null,
    userId: m.user_id ?? null,
    ownerId: m.owner_id ?? null,
    votes: votesRes.data!.filter((v) => v.family_member_id === m.id),
  }));

  // Claimed last, so a failed read above leaves it for the next try
  const { data: claimed, error: claimError } = await db
    .from('push_log')
    .upsert([{ key: reminderKey(startsAt) }], { onConflict: 'key', ignoreDuplicates: true })
    .select('key');
  if (claimError) return json({ error: claimError.message }, 500);
  if (!claimed?.length) return json({ sent: 0, reason: 'Already sent' });
  return json(await sendAll(db, (memberId) => [
    { ...reminderFor(members.find((m) => m.id === memberId), members, minutes), tag: 'countdown-reminder' },
  ]));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const body = await req.json().catch(() => ({}));

  // Phones ask for the public key before subscribing (anyone may: it's public)
  if (body?.action === 'public-key') {
    const vapid = await vapidKeys(db);
    return vapid?.publicKey ? json({ publicKey: vapid.publicKey }) : json({ error: 'No keys' }, 500);
  }

  const isReminder = body?.action === 'reminder';
  if (!isReminder && !(await callerHasRole(req))) return json({ error: 'Admin or Host login required' }, 403);
  const vapid = await vapidKeys(db);
  if (!vapid?.publicKey || !vapid.privateKey) return json({ error: 'VAPID keys not set' }, 500);
  webpush.setVapidDetails(vapid.subject!, vapid.publicKey, vapid.privateKey);
  if (isReminder) return sendReminder(db);

  const [resultsRes, songsRes, membersRes, votesRes, logRes, hiddenRes] = await Promise.all([
    // Each table is read in pages: the API stops at 1,000 rows per request
    fetchAllRows((from, to) => db.from('countdown_results').select('song_id, position, type').order('id').range(from, to)),
    fetchAllRows((from, to) => db.from('songs').select('id, title, artist').order('id').range(from, to)),
    fetchAllRows((from, to) => db.from('family_members').select('*').order('id').range(from, to)),
    fetchAllRows((from, to) => db.from('votes').select('family_member_id, song_id, rank').order('id').range(from, to)),
    fetchAllRows((from, to) => db.from('push_log').select('key').order('key').range(from, to)),
    db.rpc('mates_hidden_from_public'),
  ]);
  const failed = [resultsRes, songsRes, membersRes, votesRes, logRes].find((r) => r.error);
  if (failed) return json({ error: (failed.error as Error).message }, 500);
  // PGRST202: supabase-add-hidden-parties.sql hasn't been run, so nobody is hidden
  if (hiddenRes.error && hiddenRes.error.code !== 'PGRST202') return json({ error: hiddenRes.error.message }, 500);
  const hidden = new Set<string>(hiddenRes.data ?? []);

  const results: PlanResult[] = resultsRes.data!.map((r) => ({ songId: r.song_id, position: r.position, type: r.type }));
  const members: PlanMember[] = membersRes.data!.map((m) => ({
    id: m.id,
    name: m.name,
    winnerSongId: m.winner_song_id ?? null,
    hidden: hidden.has(m.id),
    votes: votesRes.data!.filter((v) => v.family_member_id === m.id).map((v) => ({ songId: v.song_id, rank: v.rank })),
  }));
  const plan = planPush(results, songsRes.data!, members, new Set(logRes.data!.map((r) => r.key)));

  if (plan.wipeLog) await db.from('push_log').delete().neq('key', '');

  // Claim every key in one insert: a key another call already claimed comes back missing, so it's skipped here
  const keys = [...plan.silentKeys, ...plan.messages.map((m) => m.key)];
  if (keys.length === 0) return json({ sent: 0 });
  const { data: claimed, error: claimError } = await db
    .from('push_log')
    .upsert(keys.map((key) => ({ key })), { onConflict: 'key', ignoreDuplicates: true })
    .select('key');
  if (claimError) return json({ error: claimError.message }, 500);
  const mine = new Set((claimed ?? []).map((r) => r.key));
  const toSend = plan.messages.filter((m) => mine.has(m.key));
  if (toSend.length === 0) return json({ sent: 0 });

  const { sent, removed } = await sendAll(db, (memberId) =>
    toSend.filter((message) => message.to === 'all' || (memberId && message.to.includes(memberId))));

  return json({ sent, alerts: toSend.map((m) => m.key), removed });
});
