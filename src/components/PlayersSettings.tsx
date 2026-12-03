import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { callPlayersFunction } from '../utils/auth';
import type { FamilyMember } from '../types';
import { JoinLinksSettings } from './JoinLinksSettings';
import { Icon } from './icons/Icon';

interface PlayerLogin {
  id: string;
  username: string;
  name: string;
  createdAt: string;
  lastSignInAt: string | null;
  /** The join link they used, and its rules (supabase-add-restricted-links.sql; older functions leave these out) */
  joinCode?: string | null;
  maxMates?: number;
  partyLocked?: boolean;
}

/** "Just themselves · Stays in their party", or '' for a player with the usual rules */
const restrictionText = (player: PlayerLogin) => {
  const parts: string[] = [];
  const maxMates = player.maxMates ?? 10;
  if (maxMates < 10) parts.push(maxMates === 0 ? 'Just themselves' : `Up to ${maxMates} ${maxMates === 1 ? 'mate' : 'mates'}`);
  if (player.partyLocked) parts.push('Stays in their party');
  return parts.join(' · ');
};

const formatWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never';

/**
 * Settings → Players (Admin only): the join links (each with an optional party), every player login with its mates,
 * password resets (no email, so this is the only way back in), removing a login and moving a mate.
 */
export const PlayersSettings: React.FC<{ onManageParties?: () => void }> = ({ onManageParties }) => {
  const { familyMembers, setMateOwner } = useApp();
  const { userId: myId } = useAuth();
  const [players, setPlayers] = useState<PlayerLogin[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [tempPasswords, setTempPasswords] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError('');
    try {
      const listRes = await callPlayersFunction<{ players: PlayerLogin[] }>({ action: 'list' });
      setPlayers([...listRes.players].sort((a, b) => a.name.localeCompare(b.name)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load player logins.');
      setPlayers([]);
    }
  }, []);

  useEffect(() => {
     
    load();
  }, [load]);

  const resetPassword = async (player: PlayerLogin) => {
    if (!window.confirm(`Give ${player.name} (${player.username}) a new password? Their old one stops working.`)) return;
    setBusy(player.id);
    setError('');
    try {
      const res = await callPlayersFunction<{ password: string }>({ action: 'reset', userId: player.id });
      setTempPasswords((prev) => ({ ...prev, [player.id]: res.password }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset the password.');
    } finally {
      setBusy('');
    }
  };

  const deleteLogin = async (player: PlayerLogin, mates: FamilyMember[]) => {
    if (!window.confirm(`Delete the login "${player.username}"? They won't be able to log in.`)) return;
    const deleteMates = mates.length > 0 && window.confirm(
      `Also delete their ${mates.length === 1 ? 'mate' : `${mates.length} mates`} (${mates.map((m) => m.name).join(', ')}) and their picks?\n\nOK deletes them. Cancel keeps them, looked after by Admin and Host.`
    );
    setBusy(player.id);
    setError('');
    try {
      await callPlayersFunction({ action: 'delete', userId: player.id, deleteMates });
      setNotice(`Deleted ${player.username}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete that login.');
    } finally {
      setBusy('');
    }
  };

  const moveMate = async (member: FamilyMember, ownerId: string) => {
    setError('');
    try {
      await setMateOwner(member.id, ownerId || null);
    } catch {
      setError(`Could not move ${member.name}.`);
    }
  };

  const playerIds = new Set((players ?? []).map((p) => p.id));
  const unowned = familyMembers.filter((m) => !m.ownerId || !playerIds.has(m.ownerId));

  const renderMate = (member: FamilyMember) => (
    <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
      <span className="text-sm text-gray-800">
        {member.name}
        <span className="text-gray-500"> · {member.votes.length}/10</span>
        {member.userId && playerIds.has(member.userId) && <span className="ml-1 text-xs font-semibold text-primary-600">(the login holder)</span>}
      </span>
      <label className="text-xs text-gray-600 flex items-center gap-1">
        Belongs to
        <select
          value={member.ownerId && playerIds.has(member.ownerId) ? member.ownerId : ''}
          onChange={(e) => moveMate(member, e.target.value)}
          className="border border-gray-300 rounded px-1.5 py-1 text-xs"
        >
          <option value={member.ownerId && !playerIds.has(member.ownerId) ? member.ownerId : (myId ?? '')}>Admin/Host</option>
          {(players ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.username})</option>)}
        </select>
      </label>
    </li>
  );

  return (
    <div className="players-settings space-y-6">
      {error && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">{error}</div>}
      {notice && <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700">{notice}</div>}

      <JoinLinksSettings onManageParties={onManageParties} />

      <section className="bg-white rounded-lg shadow-md p-4 sm:p-6">
        <h2 className="text-xl font-bold text-gray-800 mb-1">Player logins {players && <span className="text-gray-500 font-semibold">({players.length})</span>}</h2>
        <p className="text-sm text-gray-600 mb-4">
          No emails are kept, so if someone forgets their password, reset it here and tell them the new one. They can change it after logging in.
        </p>
        {players === null ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : players.length === 0 ? (
          <p className="text-sm text-gray-500">Nobody has joined yet.</p>
        ) : (
          <ul className="space-y-3">
            {players.map((player) => {
              const mates = familyMembers.filter((m) => m.ownerId === player.id);
              return (
                <li key={player.id} className="players-login border border-gray-200 rounded-lg p-3 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-gray-900">{player.name} <span className="font-normal text-gray-500">· {player.username}</span></div>
                      <div className="text-xs text-gray-500">
                        Joined {formatWhen(player.createdAt)}{player.joinCode && <> with <span className="font-mono">{player.joinCode}</span></>} · last in {formatWhen(player.lastSignInAt)}
                      </div>
                      {restrictionText(player) && (
                        <div className="players-login-restricted mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          <Icon name="lock" size="1em" /> {restrictionText(player)}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs sm:text-sm">
                      <button onClick={() => resetPassword(player)} disabled={busy === player.id}
                        className="px-3 py-1.5 rounded-lg bg-primary-100 text-primary-700 hover:bg-primary-200 font-semibold disabled:opacity-50">
                        Reset password
                      </button>
                      <button onClick={() => deleteLogin(player, mates)} disabled={busy === player.id}
                        className="px-3 py-1.5 rounded-lg text-red-600 hover:bg-red-50 font-semibold disabled:opacity-50">
                        Delete login
                      </button>
                    </div>
                  </div>
                  {tempPasswords[player.id] && (
                    <p className="mt-2 text-sm bg-yellow-50 border border-yellow-200 rounded px-2 py-1.5">
                      New password: <strong className="font-mono">{tempPasswords[player.id]}</strong>. Pass it on; it won't be shown again.
                    </p>
                  )}
                  {mates.length > 0 ? (
                    <ul className="mt-2 divide-y divide-gray-100">
                      {mates.map(renderMate)}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-gray-500">No mates this season.</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {unowned.length > 0 && (
        <section className="bg-white rounded-lg shadow-md p-4 sm:p-6">
          <h2 className="text-xl font-bold text-gray-800 mb-1">Added by Admin or Host</h2>
          <p className="text-sm text-gray-600 mb-2">Only Admin and Host can change these. Give one to a player login to let them look after it.</p>
          <ul className="divide-y divide-gray-100">
            {unowned.map(renderMate)}
          </ul>
        </section>
      )}
    </div>
  );
};
