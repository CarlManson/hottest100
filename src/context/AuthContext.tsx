import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { isRole, usernameFromEmail, usernameToEmail, type Role } from '../utils/auth';

/**
 * Logins and roles.
 *
 * Logins are Supabase Auth users (sign-ups off, created by hand in the dashboard).
 * Each one has a row in `user_roles` (see supabase-add-roles.sql) saying what it may do:
 *   - admin: everything
 *   - host:  mates, picks, parties, countdown results and the countdown date
 *   - player: one per person, made on the Join screen (supabase-add-players.sql). Their own mates,
 *             those mates' picks until the countdown starts, and parties they made
 * The database enforces the same rules (supabase-lock-writes.sql), so hiding a screen
 * here is only for tidiness, never the actual protection.
 */
interface AuthContextType {
  /** False until the saved session (if any) has been checked */
  ready: boolean;
  role: Role | null;
  isAdmin: boolean;
  /** Signed in with any role (admin, host or player) */
  isSignedIn: boolean;
  /** Admin or Host: may change every mate */
  isStaff: boolean;
  isPlayer: boolean;
  /** The signed-in login's id (family_members.owner_id for the mates it controls) */
  userId: string | null;
  /** What they type to log in, e.g. "sam" */
  username: string | null;
  /** The name they joined with (players only) */
  displayName: string | null;
  /**
   * A player's limits from the join link they used (supabase-add-restricted-links.sql): mates they can
   * add besides themselves, whether they're kept in their link's party (no joining, leaving or making
   * parties) and which party that is. Admin, Host and players from ordinary links get 10 / false / null.
   */
  maxMates: number;
  partyLocked: boolean;
  homePartyId: string | null;
  /**
   * Players from a link that limits mates: when their login is removed if they still have fewer than 2 picks
   * (supabase-add-idle-player-cleanup.sql). Read at sign-in and after saving an Explorer list; null for everyone else.
   */
  picksDueAt: Date | null;
  /** Reads a player's limits and deadline again */
  refreshAccess: () => Promise<void>;
  /** Resolves to an error message, or null on success */
  changePassword: (password: string) => Promise<string | null>;
  /** Resolves to an error message, or null on success */
  signIn: (username: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

interface PlayerAccess { maxMates: number; partyLocked: boolean; homePartyId: string | null; picksDueAt: Date | null }

/** The usual rules, and what everyone gets before the SQL is run */
const DEFAULT_MAX_MATES = 10;
const OPEN_ACCESS: PlayerAccess = { maxMates: DEFAULT_MAX_MATES, partyLocked: false, homePartyId: null, picksDueAt: null };

async function fetchPlayerAccess(): Promise<PlayerAccess> {
  try {
    const { data, error } = await (supabase.rpc as unknown as (fn: string) => Promise<{ data: unknown; error: unknown }>)('my_player_access');
    if (error || !data || typeof data !== 'object') return OPEN_ACCESS;
    const row = data as { maxMates?: unknown; partyLocked?: unknown; homeGroupId?: unknown; picksDueAt?: unknown };
    return {
      maxMates: typeof row.maxMates === 'number' ? row.maxMates : DEFAULT_MAX_MATES,
      partyLocked: row.partyLocked === true,
      homePartyId: typeof row.homeGroupId === 'string' ? row.homeGroupId : null,
      picksDueAt: typeof row.picksDueAt === 'string' ? new Date(row.picksDueAt) : null,
    };
  } catch {
    return OPEN_ACCESS;
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function fetchRole(): Promise<Role | null> {
  const { data, error } = await (supabase.rpc as unknown as (fn: string) => Promise<{ data: unknown; error: unknown }>)('app_role');
  if (error) {
    console.error('Could not read login role (has supabase-add-roles.sql been run?):', error);
    return null;
  }
  return isRole(data) ? data : null;
}

// Left over from the old shared login, which lived only in the browser
const clearLegacyLogin = () => {
  try {
    localStorage.removeItem('hottest100_auth');
    document.cookie = 'hottest100_session=; Max-Age=0; path=/';
  } catch {
    // Storage blocked: nothing to clear
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<Role | null>(null);
  const [user, setUser] = useState<{ id: string; email?: string; displayName?: string } | null>(null);
  const [access, setAccess] = useState<PlayerAccess>(OPEN_ACCESS);

  useEffect(() => {
    clearLegacyLogin();
    let cancelled = false;

    type SessionUser = { id: string; email?: string; user_metadata?: Record<string, unknown> } | null | undefined;
    const applySession = async (sessionUser: SessionUser) => {
      const nextRole = sessionUser ? await fetchRole().catch(() => null) : null;
      const nextAccess = nextRole === 'player' ? await fetchPlayerAccess() : OPEN_ACCESS;
      if (cancelled) return;
      setRole(nextRole);
      setAccess(nextAccess);
      setUser(sessionUser && nextRole ? {
        id: sessionUser.id,
        email: sessionUser.email,
        displayName: typeof sessionUser.user_metadata?.display_name === 'string' ? sessionUser.user_metadata.display_name : undefined,
      } : null);
      setReady(true);
    };

    // If the check fails, carry on logged out rather than leaving the splash up
    supabase.auth.getSession()
      .then(({ data }) => applySession(data.session?.user))
      .catch(() => applySession(null));

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // Run outside the auth callback, as Supabase recommends
        setTimeout(() => applySession(session?.user), 0);
      }
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const { data: signedIn, error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
    if (error) {
      return error.message === 'Invalid login credentials' ? 'Wrong username or password' : error.message;
    }
    const nextRole = await fetchRole();
    if (!nextRole) {
      await supabase.auth.signOut();
      return 'That login has no role yet. Add it to user_roles in Supabase.';
    }
    setAccess(nextRole === 'player' ? await fetchPlayerAccess() : OPEN_ACCESS);
    setRole(nextRole);
    const signedInUser = signedIn.user;
    setUser(signedInUser ? {
      id: signedInUser.id,
      email: signedInUser.email,
      displayName: typeof signedInUser.user_metadata?.display_name === 'string' ? signedInUser.user_metadata.display_name : undefined,
    } : null);
    return null;
  }, []);

  const refreshAccess = useCallback(async () => {
    if (role === 'player') setAccess(await fetchPlayerAccess());
  }, [role]);

  const changePassword = useCallback(async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    return error ? error.message : null;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setRole(null);
    setUser(null);
    setAccess(OPEN_ACCESS);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        ready,
        role,
        isAdmin: role === 'admin',
        isSignedIn: role !== null,
        isStaff: role === 'admin' || role === 'host',
        isPlayer: role === 'player',
        userId: user?.id ?? null,
        username: user ? usernameFromEmail(user.email) : null,
        displayName: user?.displayName ?? null,
        maxMates: access.maxMates,
        partyLocked: access.partyLocked,
        homePartyId: access.homePartyId,
        picksDueAt: access.picksDueAt,
        refreshAccess,
        signIn,
        signOut,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
