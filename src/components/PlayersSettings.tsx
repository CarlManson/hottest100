import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { callPlayersFunction } from '../utils/auth';
import type { FamilyMember } from '../types';
import { Icon } from './icons/Icon';

interface PlayerLogin {
  id: string;
  username: string;
  name: string;
  createdAt: string;
  lastSignInAt: string | null;
}

interface JoinLink {
  code: string;
  /** The party new players start in (join_codes.group_id) */
  groupId: string | null;
}

const joinLinkFor = (code: string) =>
  `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(code)}`;

const formatWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never';

/**
 * Settings → Players (Admin only): the join links (each with an optional party), every player login with its mates,
 * password resets (no email, so this is the only way back in), removing a login and moving a mate.
 */
export const PlayersSettings: React.FC<{ onManageParties?: () => void }> = ({ onManageParties }) => {
  const { familyMembers, setMateOwner, groups, groupsAvailable } = useApp();
  const { userId: myId } = useAuth();
  const [links, setLinks] = useState<JoinLink[] | null>(null);
  // False until supabase-add-join-links.sql is run: one link, no party
  const [linksAvailable, setLinksAvailable] = useState(true);
  const [newCode, setNewCode] = useState('');
  const [newGroupId, setNewGroupId] = useState('');
  // Changing a link's code: which link, and the new code being typed
  const [editing, setEditing] = useState<{ code: string; value: string; groupId: string } | null>(null);
  const [players, setPlayers] = useState<PlayerLogin[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [tempPasswords, setTempPasswords] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [linksRes, listRes] = await Promise.all([
        callPlayersFunction<{ available: boolean; links: JoinLink[] }>({ action: 'list-links' }),
        callPlayersFunction<{ players: PlayerLogin[] }>({ action: 'list' }),
      ]);
      setLinks(linksRes.links);
      setLinksAvailable(linksRes.available);
      setPlayers([...listRes.players].sort((a, b) => a.name.localeCompare(b.name)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load player logins.');
      setPlayers([]);
      setLinks([]);
    }
  }, []);

  useEffect(() => {
     
    load();
  }, [load]);

  const partyName = (groupId: string | null) => groups.find((g) => g.id === groupId)?.name;

  const addLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCode.trim().toLowerCase();
    setBusy('add-link');
    setError('');
    setNotice('');
    try {
      await callPlayersFunction({ action: 'add-link', code, groupId: newGroupId || null });
      setNewCode('');
      setNewGroupId('');
      const party = partyName(newGroupId || null);
      setNotice(party ? `Link added. People who join with it start in ${party}.` : 'Link added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the link.');
    } finally {
      setBusy('');
    }
  };

  // Edit a link: a new code is added with the party, then the old code goes (the old link stops
  // working); a party change alone just updates the link
  const saveLink = async (e: React.FormEvent, link: JoinLink) => {
    e.preventDefault();
    if (!editing) return;
    const code = editing.value.trim().toLowerCase();
    const groupId = editing.groupId || null;
    setBusy(link.code);
    setError('');
    setNotice('');
    try {
      if (code !== link.code) {
        if (linksAvailable) {
          await callPlayersFunction({ action: 'add-link', code, groupId });
          await callPlayersFunction({ action: 'remove-link', code: link.code });
        } else {
          // One link only until supabase-add-join-links.sql: clear the old code first
          await callPlayersFunction({ action: 'remove-link', code: link.code });
          await callPlayersFunction({ action: 'add-link', code, groupId: null });
        }
        setNotice(`Code changed to "${code}". Share the new link: the old one no longer works.`);
      } else if (groupId !== link.groupId) {
        await callPlayersFunction({ action: 'update-link', code: link.code, groupId });
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the link.');
      await load();
    } finally {
      setBusy('');
    }
  };

  const removeLink = async (link: JoinLink) => {
    if (!window.confirm(`Remove the link with code "${link.code}"? Anyone who hasn't joined yet won't be able to use it. Logins already made keep working.`)) return;
    setBusy(link.code);
    setError('');
    setNotice('');
    try {
      await callPlayersFunction({ action: 'remove-link', code: link.code });
      setNotice(`Removed the "${link.code}" link.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the link.');
    } finally {
      setBusy('');
    }
  };

  const copyLink = async (code: string) => {
    const url = joinLinkFor(code);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(code);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      window.prompt('Copy this link:', url);
    }
  };

  // Parties to start people in: any party works, closed ones too (the Admin is choosing)
  const partyOptions = groupsAvailable ? [...groups].sort((a, b) => a.name.localeCompare(b.name)) : [];
  const showParties = linksAvailable && partyOptions.length > 0;
  const canAddLink = linksAvailable || (links?.length ?? 0) === 0;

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

      <section className="players-join-links bg-white rounded-lg shadow-md p-4 sm:p-6">
        <h2 className="text-xl font-bold text-gray-800 mb-1">Join links</h2>
        <p className="text-sm text-gray-600 mb-4">
          Anyone with a link can make their own login and pick for themselves and the mates they add.
          They can't change anyone else's. Give a link a party and everyone who joins with it starts in that party
          (they can still join or leave parties after). Remove a link to stop new people joining with it.
          {onManageParties && (
            <>
              {' '}
              <button type="button" onClick={onManageParties} className="players-manage-parties underline font-semibold text-primary-600">
                {partyOptions.length ? 'Manage parties' : 'Make a party first'}
              </button>
            </>
          )}
        </p>

        {links === null ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : links.length === 0 ? (
          <p className="text-sm text-gray-500 mb-4">Joining is off until you add a link.</p>
        ) : (
          <ul className="players-join-list divide-y divide-gray-100 mb-4">
            {links.map((link) => (
              <li key={link.code} className="players-join-row py-3 space-y-2">
                {editing?.code === link.code ? (
                  <form onSubmit={(e) => saveLink(e, link)} className="players-join-edit space-y-2 text-sm">
                    <label className="block">
                      <span className="block text-xs font-semibold text-gray-700 mb-1">Code</span>
                      <input
                        value={editing.value}
                        onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                        aria-label={`Code for the ${link.code} link`}
                        className="w-full p-2 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none"
                        autoCapitalize="none"
                        autoFocus
                        minLength={4}
                        required
                      />
                      {editing.value.trim().toLowerCase() !== link.code && (
                        <span className="block mt-1 text-xs text-amber-700">The old link stops working once you save. Logins already made keep working.</span>
                      )}
                    </label>
                    {showParties && (
                      <label className="block">
                        <span className="block text-xs font-semibold text-gray-700 mb-1">New players start in</span>
                        <select
                          value={editing.groupId}
                          onChange={(e) => setEditing({ ...editing, groupId: e.target.value })}
                          className="w-full p-2 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none"
                        >
                          <option value="">No party</option>
                          {partyOptions.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                        </select>
                      </label>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={busy === link.code || editing.value.trim().length < 4}
                        className="px-4 py-1.5 rounded-lg bg-primary-500 text-white hover:bg-primary-600 font-semibold disabled:opacity-50"
                      >
                        {busy === link.code ? 'Saving…' : 'Save'}
                      </button>
                      <button type="button" onClick={() => setEditing(null)} className="px-4 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 font-semibold">
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLink(link)}
                        disabled={busy === link.code}
                        className="ml-auto px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 font-semibold disabled:opacity-50"
                      >
                        Remove link
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-gray-800">{partyName(link.groupId) ?? 'No party'}</span>
                      <span className="text-xs text-gray-500">code “{link.code}”</span>
                      <button
                        type="button"
                        onClick={() => setEditing({ code: link.code, value: link.code, groupId: link.groupId ?? '' })}
                        className="players-join-edit-button p-1 rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                        aria-label={`Edit the ${link.code} link`}
                        title="Change the code or party"
                      >
                        <Icon name="edit" size="1.1em" />
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm">
                      <code className="players-join-link flex-1 bg-gray-100 rounded px-2 py-1.5 break-all">{joinLinkFor(link.code)}</code>
                      <button onClick={() => copyLink(link.code)} className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 font-semibold">
                        {copied === link.code ? 'Copied!' : 'Copy link'}
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        {canAddLink && (
          <form onSubmit={addLink} className="players-join-add flex flex-col sm:flex-row gap-2">
            <input
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="New code, e.g. bluey-2027"
              aria-label="New join code"
              className="flex-1 p-2 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none"
              autoCapitalize="none"
              minLength={4}
              required
            />
            {showParties && (
              <select
                value={newGroupId}
                onChange={(e) => setNewGroupId(e.target.value)}
                aria-label="Party new players start in"
                className="p-2 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none"
              >
                <option value="">No party</option>
                {partyOptions.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            )}
            <button
              type="submit"
              disabled={busy === 'add-link' || newCode.trim().length < 4}
              className="px-5 py-2 bg-primary-500 text-white font-bold rounded-lg hover:bg-primary-600 disabled:opacity-50"
            >
              {busy === 'add-link' ? 'Adding…' : 'Add link'}
            </button>
          </form>
        )}
        {!linksAvailable && (
          <p className="mt-3 text-xs text-gray-500">
            Run <code>supabase-add-join-links.sql</code> to have more than one link and give each link a party.
          </p>
        )}
      </section>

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
                      <div className="text-xs text-gray-500">Joined {formatWhen(player.createdAt)} · last in {formatWhen(player.lastSignInAt)}</div>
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
