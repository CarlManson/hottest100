import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { groupSlug, hiddenMateIds, partyErrorMessage } from '../utils/groups';
import type { Group } from '../types';
import { Icon } from './icons/Icon';

type Draft = { id?: string; name: string; emoji: string; memberIds: string[]; startIds: string[]; closed?: boolean; hidden?: boolean };

/** Players' parties need this many mates; Admin/Host can make empty ones */
const MIN_PARTY_MATES = 3;

const emptyDraft: Draft = { name: '', emoji: '', memberIds: [], startIds: [] };

/** Party management: the Parties page (Admin/Host) and the Mates & Picks page (stored in the `groups` tables) */
export const PartyManager: React.FC = () => {
  const { groups, groupsAvailable, groupsClosedAvailable, groupsHiddenAvailable, familyMembers, saveGroup, removeGroup, setMateInGroup } = useApp();
  const { isStaff, isPlayer, userId } = useAuth();
  // Anyone can make a party with anyone's mates in it; only its maker (or Admin/Host) changes it
  const canEditGroup = (group: Group) => isStaff || (!!userId && group.ownerId === userId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState('');
  // Joining: a player puts their own mates into anyone's party (one tap per mate)
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [joinError, setJoinError] = useState<{ groupId: string; message: string } | null>(null);

  if (!groupsAvailable) {
    return (
      <div className="party-manager bg-yellow-50 border border-yellow-200 rounded-xl p-4 sm:p-6 mb-4 sm:mb-6 text-sm text-yellow-900">
        <h3 className="text-lg font-bold mb-2">Parties aren't set up yet</h3>
        <p>Run <code className="bg-yellow-100 px-1 rounded">supabase-add-groups.sql</code> in the Supabase SQL Editor, then reload this page.</p>
      </div>
    );
  }

  const members = [...familyMembers].sort((a, b) => a.name.localeCompare(b.name));
  // Players can't pass on other people's mates from a hidden party, or hide them by adding them to one (the database checks too)
  const inHiddenParty = new Set(groups.filter(g => g.hidden).flatMap(g => g.memberIds));
  const canPick = (id: string, ownerId?: string) =>
    isStaff || (!!userId && ownerId === userId) || !!draft?.startIds.includes(id) || !(draft?.hidden || inHiddenParty.has(id));
  const pickable = members.filter(m => canPick(m.id, m.ownerId));
  // Mates a hidden party won't hide, because they're in a visible one too
  const stillVisible = draft?.hidden
    ? (() => {
        const hiddenIds = hiddenMateIds([...groups.filter(g => g.id !== draft.id), { id: '', name: '', memberIds: draft.memberIds, hidden: true }]);
        return members.filter(m => draft.memberIds.includes(m.id) && !hiddenIds.has(m.id)).map(m => m.name);
      })()
    : [];
  const memberName = (id: string) => familyMembers.find(m => m.id === id)?.name;
  // The mates this player's login looks after, themselves first
  const myMates = isPlayer && userId
    ? familyMembers
        .filter(m => m.ownerId === userId)
        .sort((a, b) => Number(b.userId === userId) - Number(a.userId === userId) || a.name.localeCompare(b.name))
    : [];
  // Closed parties can't be joined, but a player can still take their own mates out
  const hasMyMates = (group: Group) => myMates.some(m => group.memberIds.includes(m.id));
  const canJoin = (group: Group) => isPlayer && myMates.length > 0 && !canEditGroup(group) && (!group.closed || hasMyMates(group));

  const toggleMateInGroup = async (group: Group, memberId: string) => {
    const inGroup = group.memberIds.includes(memberId);
    // Everyone stays in at least one party (the database checks this too, supabase-require-party.sql)
    if (inGroup && !groups.some(g => g.id !== group.id && g.memberIds.includes(memberId))) {
      const mate = familyMembers.find(m => m.id === memberId);
      const isMe = !!userId && mate?.userId === userId;
      setJoinError({
        groupId: group.id,
        message: `${isMe ? 'You need' : `${mate?.name ?? 'They'} needs`} to be in at least one party. Join another one first, then leave ${group.name}.`,
      });
      return;
    }
    setBusy(`${group.id}-${memberId}`);
    setJoinError(null);
    try {
      await setMateInGroup(group.id, memberId, !inGroup);
    } catch (err) {
      setJoinError({ groupId: group.id, message: partyErrorMessage(err, 'Could not change the party. Please try again.') });
    } finally {
      setBusy('');
    }
  };

  const startEdit = (group: Group) =>
    setDraft({ id: group.id, name: group.name, emoji: group.emoji ?? '', memberIds: [...group.memberIds], startIds: [...group.memberIds], closed: group.closed, hidden: group.hidden });

  const toggleMember = (id: string) =>
    setDraft(d => d && {
      ...d,
      memberIds: d.memberIds.includes(id) ? d.memberIds.filter(m => m !== id) : [...d.memberIds, id],
    });

  const handleSave = async () => {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) return setError('Give the party a name');
    const clash = groups.find(g => g.id !== draft.id && groupSlug(g.name) === groupSlug(name));
    if (clash) return setError(`There's already a party called "${clash.name}"`);
    // A player's party needs at least 3 mates in it; Admin/Host can make empty ones and fill them later
    if (!isStaff && draft.memberIds.length < MIN_PARTY_MATES) return setError(`Pick at least ${MIN_PARTY_MATES} mates for the party`);

    setSaving(true);
    setError('');
    try {
      await saveGroup({ id: draft.id, name, emoji: draft.emoji, memberIds: draft.memberIds, closed: draft.closed, hidden: isStaff ? draft.hidden : undefined }, draft.startIds);
      setDraft(null);
    } catch (err) {
      // A name can clash with a hidden party this login can't see
      if ((err as { code?: string } | null)?.code === '23505') setError('That party name is taken. Try another.');
      else setError(partyErrorMessage(err, err instanceof Error ? err.message : 'Could not save the party. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (group: Group) => {
    if (!window.confirm(`Delete "${group.name}"? Mates and their votes are not affected.${group.hidden ? ' It was hidden, so mates who were only in it will show to everyone.' : ''}`)) return;
    try {
      await removeGroup(group.id);
      if (draft?.id === group.id) setDraft(null);
    } catch (err) {
      alert(partyErrorMessage(err, 'Could not delete the party. Please try again.'));
    }
  };

  const copyLink = async (group: Group, tv: boolean) => {
    const url = `${window.location.origin}${window.location.pathname}?group=${groupSlug(group.name)}#${tv ? 'tv' : 'home'}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(`${group.id}-${tv}`);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      window.prompt('Copy this link:', url);
    }
  };

  return (
    <div className="party-manager mb-4 sm:mb-6">
      <div className="bg-white rounded-xl shadow-lg p-4 sm:p-6 border-2 border-primary-200">
        <div className="flex items-center justify-between gap-3 mb-2">
          <h3 className="text-xl sm:text-2xl font-bold text-gray-800">Parties</h3>
          {!draft && (
            <button
              onClick={() => { setDraft({ ...emptyDraft, closed: groupsClosedAvailable ? false : undefined, hidden: groupsHiddenAvailable ? false : undefined }); setError(''); }}
              className="px-4 py-2 bg-primary-500 text-white font-bold rounded-lg hover:bg-primary-600 transition text-sm"
            >
              + New party
            </button>
          )}
        </div>
        <p className="text-sm text-gray-600 mb-4">
          Everyone can switch the home page, leaderboard and TV mode to a party. Put anyone's mates in yours; mates can be in more than one party.
          {isPlayer && ' You can change the parties you made, and join any other party that isn\'t closed with you and your mates.'}
        </p>

        {draft && (
          <div className="border-2 border-primary-200 rounded-lg p-4 mb-6 space-y-4 bg-primary-50/40">
            <div className="flex gap-3">
              <label className="w-20">
                <span className="block text-xs font-semibold text-gray-700 mb-1">Emoji</span>
                <input
                  value={draft.emoji}
                  onChange={e => setDraft({ ...draft, emoji: e.target.value })}
                  maxLength={4}
                  placeholder="🏡"
                  className="w-full p-2 border-2 border-gray-200 rounded-lg text-center focus:border-primary-500 focus:outline-none"
                />
              </label>
              <label className="flex-1">
                <span className="block text-xs font-semibold text-gray-700 mb-1">Name</span>
                <input
                  value={draft.name}
                  maxLength={40}
                  onChange={e => { setDraft({ ...draft, name: e.target.value }); setError(''); }}
                  placeholder="e.g. The Fair Family"
                  autoFocus
                  className="w-full p-2 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none"
                />
              </label>
            </div>

            <fieldset>
              <legend className="text-xs font-semibold text-gray-700 mb-2">
                Mates ({draft.memberIds.length} selected{!isStaff && `, at least ${MIN_PARTY_MATES}`})
              </legend>
              {pickable.length === 0 ? (
                <p className="text-sm text-gray-500">Add some on Mates & Picks first.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {pickable.map(m => (
                    <label
                      key={m.id}
                      className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer text-sm transition ${
                        draft.memberIds.includes(m.id) ? 'bg-primary-100 ring-1 ring-primary-300' : 'bg-white ring-1 ring-gray-200 hover:ring-gray-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={draft.memberIds.includes(m.id)}
                        onChange={() => toggleMember(m.id)}
                        className="accent-primary-500"
                      />
                      <span className="truncate">{m.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>

            {draft.closed !== undefined && (
              <label className="party-closed-toggle flex items-start gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.closed}
                  onChange={e => setDraft({ ...draft, closed: e.target.checked })}
                  className="accent-primary-500 mt-0.5"
                />
                <span>
                  <span className="font-semibold text-gray-800">Closed party</span>
                  <span className="block text-xs text-gray-600">
                    Others can't join it. Only {isStaff ? 'the Admin, Host and whoever made it' : 'you (and the Admin)'} can add mates.
                  </span>
                </span>
              </label>
            )}

            {isStaff && draft.hidden !== undefined && (
              <label className="party-hidden-toggle flex items-start gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.hidden}
                  onChange={e => setDraft({ ...draft, hidden: e.target.checked })}
                  className="accent-primary-500 mt-0.5"
                />
                <span>
                  <span className="font-semibold text-gray-800">Hidden party</span>
                  <span className="block text-xs text-gray-600">
                    Only people in it can see the party and its mates, and only while they're logged in. The Admin and Host always can. It won't show when casting or on fairest100.au/tv.
                  </span>
                  {stillVisible.length > 0 && (
                    <span className="party-hidden-note block text-xs font-semibold text-amber-800 mt-1">
                      Also in a party that isn't hidden, so everyone still sees them: {stillVisible.join(', ')}
                    </span>
                  )}
                </span>
              </label>
            )}

            {error && <p className="text-sm text-red-600">{error}</p>}

            <div className="flex gap-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-5 py-2 bg-primary-500 text-white font-bold rounded-lg hover:bg-primary-600 transition disabled:opacity-50"
              >
                {saving ? 'Saving…' : draft.id ? 'Save changes' : 'Create party'}
              </button>
              <button
                onClick={() => { setDraft(null); setError(''); }}
                className="px-5 py-2 bg-gray-200 text-gray-700 font-bold rounded-lg hover:bg-gray-300 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {groups.length === 0 && !draft ? (
          <p className="text-sm text-gray-500">No parties yet. Make one to give a household, workplace or friend group its own leaderboard.</p>
        ) : (
          <ul className="space-y-3">
            {groups.map(group => (
              <li key={group.id} className="border border-gray-200 rounded-lg p-3 sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-gray-900">
                      {group.emoji && <span className="mr-1.5">{group.emoji}</span>}
                      {group.name}
                      {group.closed && <span className="party-closed-badge ml-1.5 inline-block align-[-0.15em] text-gray-600"><Icon name="lock" size="1.1em" title="Closed party" /></span>}
                      {group.hidden && <span className="party-hidden-badge ml-2 inline-block px-2 py-0.5 rounded-full bg-gray-200 text-gray-700 text-xs font-semibold align-middle">Hidden</span>}
                    </div>
                    <div className="text-xs sm:text-sm text-gray-600 mt-0.5">
                      {group.memberIds.length === 0
                        ? 'No members yet'
                        : group.memberIds.map(memberName).filter(Boolean).join(', ')}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs sm:text-sm">
                    <button onClick={() => copyLink(group, false)} className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 font-semibold">
                      {copied === `${group.id}-false` ? 'Copied!' : 'Copy link'}
                    </button>
                    <button onClick={() => copyLink(group, true)} className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 font-semibold">
                      {copied === `${group.id}-true` ? 'Copied!' : 'Copy TV link'}
                    </button>
                    {canJoin(group) && (
                      <button
                        onClick={() => { setJoiningId(joiningId === group.id ? null : group.id); setJoinError(null); }}
                        aria-expanded={joiningId === group.id}
                        className={`party-join-button px-3 py-1.5 rounded-lg font-semibold ${
                          joiningId === group.id ? 'bg-primary-500 text-white' : 'bg-primary-100 text-primary-700 hover:bg-primary-200'
                        }`}
                      >
                        {joiningId === group.id ? 'Done' : hasMyMates(group) ? 'Joined ✓' : 'Join'}
                      </button>
                    )}
                    {canEditGroup(group) && <>
                      <button onClick={() => { startEdit(group); setError(''); }} className="px-3 py-1.5 rounded-lg bg-primary-100 text-primary-700 hover:bg-primary-200 font-semibold">
                        Edit
                      </button>
                      <button onClick={() => handleDelete(group)} className="px-3 py-1.5 rounded-lg text-red-600 hover:bg-red-50 font-semibold">
                        Delete
                      </button>
                    </>}
                  </div>
                </div>
                {canJoin(group) && joiningId === group.id && (
                  <div className="party-join-panel mt-3 pt-3 border-t border-gray-100">
                    <p className="text-xs font-semibold text-gray-700 mb-2">
                      {group.closed
                        ? `${group.name} is closed: you can take yours out, but not add more`
                        : `Tap to put ${myMates.length === 1 ? 'yourself' : 'you and your mates'} in or out of ${group.name}`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {myMates.filter(m => !group.closed || group.memberIds.includes(m.id)).map(m => {
                        const inGroup = group.memberIds.includes(m.id);
                        const isBusy = busy === `${group.id}-${m.id}`;
                        return (
                          <button
                            key={m.id}
                            onClick={() => toggleMateInGroup(group, m.id)}
                            disabled={!!busy}
                            aria-pressed={inGroup}
                            className={`party-join-chip flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold transition disabled:opacity-60 ${
                              inGroup ? 'bg-primary-500 text-white' : 'bg-white text-gray-700 ring-1 ring-gray-300 hover:ring-primary-300'
                            }`}
                          >
                            <span aria-hidden="true">{isBusy ? '…' : inGroup ? '✓' : '+'}</span>
                            {m.name}{m.userId === userId && <span className="opacity-75 font-normal">(you)</span>}
                          </button>
                        );
                      })}
                    </div>
                    {joinError?.groupId === group.id && <p className="text-sm text-red-600 mt-2">{joinError.message}</p>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
