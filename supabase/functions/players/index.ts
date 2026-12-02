import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { fetchAllRows } from '../_shared/fetchAllRows.ts';

// Player logins (supabase-add-players.sql). No emails: a username becomes
// <username>@players.fairest100.au, an address nobody ever sees or emails.
//
//   join          anyone with a join code: makes a login + their own mate, put in the code's party
//   list-links    Admin: every join code with its party (join_codes, supabase-add-join-links.sql)
//   add-link      Admin: a new join code, with an optional party and label
//   update-link   Admin: change a code's party and label
//   remove-link   Admin: delete a code (links with it stop working)
//   get-code      Admin: the single join code (before supabase-add-join-links.sql; kept for old pages)
//   set-code      Admin: change the single join code (empty turns joining off)
//   list          Admin: every player login with its mates
//   reset         Admin: give a login a new temporary password
//   delete        Admin: remove a login (and, if asked, its mates)
//
// Deploy with verify_jwt off (the Join screen has no login yet); every Admin action checks
// app_role() from the caller's own token.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// Keep in step with src/utils/auth.ts
const PLAYER_EMAIL_DOMAIN = 'players.fairest100.au';
const RESERVED = new Set(['admin', 'host', 'root', 'fairest100', 'support', 'triplej', 'everyone']);
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{1,19}$/;
const MIN_PASSWORD = 6;
const MAX_WRONG_CODES = 10; // per IP, per 15 minutes

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey, x-client-info',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function callerRole(req: Request): Promise<string | null> {
  const authorization = req.headers.get('Authorization');
  if (!authorization) return null;
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data, error } = await client.rpc('app_role');
  return error ? null : (data as string | null);
}

const usernameFromEmail = (email?: string) => (email ?? '').split('@')[0];

const tempPassword = () => {
  // Easy to read out loud: no 0/O or 1/l
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
};

async function listPlayerUsers() {
  const { data: roles } = await fetchAllRows((from, to) =>
    admin.from('user_roles').select('user_id').eq('role', 'player').order('user_id').range(from, to));
  const ids = new Set((roles ?? []).map((r: { user_id: string }) => r.user_id));
  const users = [];
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    users.push(...data.users.filter((u) => ids.has(u.id)));
    if (data.users.length < 200) break;
  }
  return users;
}

interface JoinLink { code: string; groupId: string | null; label: string | null }

const cleanLabel = (value: unknown) => String(value ?? '').trim().slice(0, 40) || null;

const normaliseCode = (value: unknown) => String(value ?? '').trim().toLowerCase();

// join_codes doesn't exist until supabase-add-join-links.sql is run
const isMissingTable = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === '42P01' || error.code === 'PGRST205' || /join_codes.*(does not exist|schema cache)/.test(error.message ?? ''));

/** Every join code. Before the SQL is run, the single code in join_config (with no party). */
async function readLinks(): Promise<{ available: boolean; labels: boolean; links: JoinLink[] }> {
  const query = (columns: string) => admin.from('join_codes').select(columns).order('created_at').order('code');
  let labels = true;
  let { data, error } = await query('code, group_id, label');
  // join_codes.label comes with supabase-add-join-link-labels.sql
  if (error && error.code === '42703') {
    labels = false;
    ({ data, error } = await query('code, group_id'));
  }
  if (isMissingTable(error)) {
    const { data: config } = await admin.from('join_config').select('code').eq('id', 1).maybeSingle();
    const code = (config?.code ?? '').trim();
    return { available: false, labels: false, links: code ? [{ code, groupId: null, label: null }] : [] };
  }
  if (error) throw error;
  return {
    available: true,
    labels,
    links: ((data ?? []) as Array<{ code: string; group_id: string | null; label?: string | null }>)
      .map((row) => ({ code: row.code, groupId: row.group_id, label: row.label ?? null })),
  };
}

async function checkParty(groupId: unknown): Promise<string | null> {
  const id = String(groupId ?? '');
  if (!id) return null;
  const { data } = await admin.from('groups').select('id').eq('id', id).maybeSingle();
  if (!data) throw new Response(JSON.stringify({ error: "That party doesn't exist any more" }), { status: 400 });
  return id;
}

async function join(req: Request, body: Record<string, unknown>) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { count } = await admin.from('join_attempts').select('id', { count: 'exact', head: true })
    .eq('ip', ip).gte('at', since);
  if ((count ?? 0) >= MAX_WRONG_CODES) {
    return json({ error: 'Too many wrong codes. Try again in 15 minutes.' }, 429);
  }

  const { links } = await readLinks();
  if (!links.length) return json({ error: "Joining isn't open yet. Ask whoever runs your Fairest 100." }, 403);

  const code = normaliseCode(body.code);
  const link = code ? links.find((l) => normaliseCode(l.code) === code) : undefined;
  if (!link) {
    await admin.from('join_attempts').insert({ ip });
    return json({ error: "That join code isn't right. Check it with whoever sent you the link." }, 403);
  }

  const name = String(body.name ?? '').trim().slice(0, 40);
  const username = String(body.username ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!name) return json({ error: 'Add your name' }, 400);
  if (!USERNAME_RE.test(username)) {
    return json({ error: 'Usernames are 2 to 20 letters or numbers (dots, dashes and underscores are fine too)' }, 400);
  }
  if (RESERVED.has(username)) return json({ error: 'That username is taken. Try another.' }, 409);
  if (password.length < MIN_PASSWORD) return json({ error: `Passwords need at least ${MIN_PASSWORD} characters` }, 400);

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: `${username}@${PLAYER_EMAIL_DOMAIN}`,
    password,
    email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (createError || !created.user) {
    const taken = /already|registered|exists/i.test(createError?.message ?? '');
    return json({ error: taken ? 'That username is taken. Try another.' : 'Could not make your login. Please try again.' }, taken ? 409 : 500);
  }

  const userId = created.user.id;
  const { error: roleError } = await admin.from('user_roles').insert({ user_id: userId, role: 'player' });
  if (roleError) {
    await admin.auth.admin.deleteUser(userId);
    return json({ error: 'Could not make your login. Please try again.' }, 500);
  }

  // Their own mate, ready for picks, in the link's party (they can change parties later)
  const { data: mate } = await admin.from('family_members')
    .insert({ name, owner_id: userId, user_id: userId }).select('id').single();
  let groupId: string | null = null;
  if (mate && link.groupId) {
    const { error: partyError } = await admin.from('group_members')
      .insert({ group_id: link.groupId, family_member_id: mate.id });
    if (!partyError) groupId = link.groupId;
  }

  return json({ ok: true, username, groupId });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Bad request' }, 400);
  }

  try {
    if (body.action === 'join') return await join(req, body);

    if ((await callerRole(req)) !== 'admin') return json({ error: 'Admin only' }, 403);

    switch (body.action) {
      case 'list-links':
        return json(await readLinks());
      case 'add-link': {
        const code = normaliseCode(body.code);
        if (code.length < 4) return json({ error: 'Make the code at least 4 characters' }, 400);
        const groupId = await checkParty(body.groupId);
        const { available, labels, links } = await readLinks();
        if (links.some((l) => normaliseCode(l.code) === code)) return json({ error: 'There is already a link with that code' }, 409);
        if (!available) {
          if (groupId || links.length) {
            return json({ error: 'Run supabase-add-join-links.sql to have more than one link, or links with a party' }, 400);
          }
          const { error } = await admin.from('join_config').upsert({ id: 1, code, updated_at: new Date().toISOString() });
          if (error) throw error;
          return json({ ok: true });
        }
        const row: Record<string, unknown> = { code, group_id: groupId };
        if (labels) row.label = cleanLabel(body.label);
        const { error } = await admin.from('join_codes').insert(row);
        if (error) throw error;
        return json({ ok: true });
      }
      case 'update-link': {
        const code = normaliseCode(body.code);
        const groupId = await checkParty(body.groupId);
        const changes: Record<string, unknown> = { group_id: groupId };
        if ('label' in body && (await readLinks()).labels) changes.label = cleanLabel(body.label);
        const { error } = await admin.from('join_codes').update(changes).eq('code', code);
        if (isMissingTable(error)) return json({ error: 'Run supabase-add-join-links.sql to give links a party' }, 400);
        if (error) throw error;
        return json({ ok: true });
      }
      case 'remove-link': {
        const code = normaliseCode(body.code);
        const { available } = await readLinks();
        const { error } = available
          ? await admin.from('join_codes').delete().eq('code', code)
          : await admin.from('join_config').update({ code: null, updated_at: new Date().toISOString() }).eq('id', 1);
        if (error) throw error;
        return json({ ok: true });
      }
      case 'get-code': {
        const { data } = await admin.from('join_config').select('code').eq('id', 1).maybeSingle();
        return json({ code: data?.code ?? '' });
      }
      case 'set-code': {
        const code = String(body.code ?? '').trim();
        if (code && code.length < 4) return json({ error: 'Make the code at least 4 characters' }, 400);
        const { error } = await admin.from('join_config')
          .upsert({ id: 1, code: code || null, updated_at: new Date().toISOString() });
        if (error) throw error;
        return json({ ok: true, code });
      }
      case 'list': {
        const users = await listPlayerUsers();
        return json({
          players: users.map((u) => ({
            id: u.id,
            username: usernameFromEmail(u.email),
            name: (u.user_metadata?.display_name as string | undefined) ?? usernameFromEmail(u.email),
            createdAt: u.created_at,
            lastSignInAt: u.last_sign_in_at ?? null,
          })),
        });
      }
      case 'reset': {
        const userId = String(body.userId ?? '');
        const { data: role } = await admin.from('user_roles').select('role').eq('user_id', userId).maybeSingle();
        if (role?.role !== 'player') return json({ error: 'Only player logins can be reset here' }, 400);
        const password = tempPassword();
        const { error } = await admin.auth.admin.updateUserById(userId, { password });
        if (error) throw error;
        return json({ ok: true, password });
      }
      case 'delete': {
        const userId = String(body.userId ?? '');
        const { data: role } = await admin.from('user_roles').select('role').eq('user_id', userId).maybeSingle();
        if (role?.role !== 'player') return json({ error: 'Only player logins can be deleted here' }, 400);
        if (body.deleteMates) await admin.from('family_members').delete().eq('owner_id', userId);
        const { error } = await admin.auth.admin.deleteUser(userId);
        if (error) throw error;
        return json({ ok: true });
      }
      default:
        return json({ error: 'Unknown action' }, 400);
    }
  } catch (err) {
    if (err instanceof Response) {
      return new Response(err.body, { status: err.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    console.error(err);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
});
