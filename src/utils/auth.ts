import { supabase } from '../lib/supabase';

// Login helpers shared by AuthContext and the edge function calls. See AuthContext.tsx.

export type Role = 'admin' | 'host' | 'player';

/** Domain added to the Admin and Host usernames, so "host" signs in as host@fairest100.au */
export const LOGIN_EMAIL_DOMAIN = 'fairest100.au';
/**
 * Players' made-up addresses: "sam" signs in as sam@players.fairest100.au. Nothing is ever emailed.
 * Keep in step with supabase/functions/players/index.ts.
 */
export const PLAYER_EMAIL_DOMAIN = 'players.fairest100.au';
const STAFF_USERNAMES = ['admin', 'host'];

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  host: 'Host',
  player: 'Player',
};

export const usernameToEmail = (username: string): string => {
  const trimmed = username.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  return `${trimmed}@${STAFF_USERNAMES.includes(trimmed) ? LOGIN_EMAIL_DOMAIN : PLAYER_EMAIL_DOMAIN}`;
};

/** "sam@players.fairest100.au" → "sam" */
export const usernameFromEmail = (email?: string | null): string => (email ?? '').split('@')[0];

/** A username suggestion from someone's name: "Sam O'Neil" → "samoneil" */
export const suggestUsername = (name: string): string =>
  name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 20);

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{1,19}$/;
export const MIN_PASSWORD_LENGTH = 6;

export const isRole = (value: unknown): value is Role => value === 'admin' || value === 'host' || value === 'player';

/** Bearer token for edge function calls: the signed-in user's, else the public key */
export async function authHeader(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  return `Bearer ${data.session?.access_token ?? import.meta.env.VITE_SUPABASE_ANON_KEY}`;
}

/** Calls the `players` edge function (join, and the Admin's player tools) */
export async function callPlayersFunction<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/players`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: await authHeader(),
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Something went wrong. Please try again.');
  return data as T;
}
