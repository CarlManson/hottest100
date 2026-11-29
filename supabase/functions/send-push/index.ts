// Sends song alerts to phones that subscribed, even when Fairest 100 is closed (web push).
//
// The Admin/Host browser calls this after each change to the countdown. It reads the countdown
// itself, works out what's new (see ../_shared/pushPlan.ts) and sends each alert once, however
// many browsers call it.
//
// Setup (once):
//   1. Run supabase-add-push.sql
//   2. supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
//      (the public key also goes in src/config/brand.ts as pushPublicKey)
//   3. supabase functions deploy send-push

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import webpush from 'npm:web-push@3.6.7';
import { planPush, type PlanMember, type PlanResult } from '../_shared/pushPlan.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY');
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY');
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@fairest100.au';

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await callerHasRole(req))) return json({ error: 'Admin or Host login required' }, 403);
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return json({ error: 'VAPID keys not set' }, 500);

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  const [resultsRes, songsRes, membersRes, votesRes, logRes] = await Promise.all([
    db.from('countdown_results').select('song_id, position, type'),
    db.from('songs').select('id, title, artist'),
    db.from('family_members').select('*'),
    db.from('votes').select('family_member_id, song_id, rank'),
    db.from('push_log').select('key'),
  ]);
  const failed = [resultsRes, songsRes, membersRes, votesRes, logRes].find((r) => r.error);
  if (failed) return json({ error: failed.error!.message }, 500);

  const results: PlanResult[] = resultsRes.data!.map((r) => ({ songId: r.song_id, position: r.position, type: r.type }));
  const members: PlanMember[] = membersRes.data!.map((m) => ({
    id: m.id,
    name: m.name,
    winnerSongId: m.winner_song_id ?? null,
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

  const { data: subs, error: subsError } = await db.from('push_subscriptions').select('endpoint, p256dh, auth, member_id');
  if (subsError) return json({ error: subsError.message }, 500);

  let sent = 0;
  const gone: string[] = [];
  await Promise.all(
    toSend.flatMap((message) =>
      (subs ?? [])
        .filter((s) => message.to === 'all' || (s.member_id && message.to.includes(s.member_id)))
        .map(async (s) => {
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              JSON.stringify({ title: message.title, body: message.body, tag: message.tag }),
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

  return json({ sent, alerts: toSend.map((m) => m.key), removed: gone.length });
});
