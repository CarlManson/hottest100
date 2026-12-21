import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { callPlayersFunction } from '../utils/auth';
import { Icon } from './icons/Icon';

interface JoinLink {
  code: string;
  /** The party new players start in (join_codes.group_id) */
  groupId: string | null;
  /** A name for the link (join_codes.label, supabase-add-join-link-labels.sql) */
  label: string | null;
  /** Mates people who join with it can add besides themselves (0-10, supabase-add-restricted-links.sql) */
  maxMates: number;
  /** Most people who can join with it, or null for no limit */
  maxJoins: number | null;
  /** People who join with it stay in its party */
  partyLocked: boolean;
  /** How many have joined with it so far */
  joins: number;
}

const MAX_MATES = 10;

/** The link form: a new link, or changes to the link with code `original` */
interface LinkForm {
  original: string | null;
  label: string;
  code: string;
  groupId: string;
  maxMates: number;
  /** Text box: empty = no limit */
  maxJoins: string;
  partyLocked: boolean;
}

const joinLinkFor = (code: string) =>
  `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(code)}`;

const inputClass = 'w-full p-2 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none bg-white';

/**
 * Settings → Players → Join links (Admin only). Each link has a code, an optional label and the
 * party that new players start in (required, so nobody ends up in none). All through the `players` edge function, since the
 * codes are server-only (join_codes has no public policies).
 */
export const JoinLinksSettings: React.FC<{ onManageParties?: () => void }> = ({ onManageParties }) => {
  const { groups, groupsAvailable } = useApp();
  const [links, setLinks] = useState<JoinLink[] | null>(null);
  // False until supabase-add-join-links.sql is run: one link, no party
  const [available, setAvailable] = useState(true);
  // False until supabase-add-join-link-labels.sql is run
  const [labels, setLabels] = useState(true);
  // False until supabase-add-restricted-links.sql is run (and the players function is updated)
  const [limits, setLimits] = useState(false);
  const [form, setForm] = useState<LinkForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await callPlayersFunction<{ available: boolean; labels?: boolean; limits?: boolean; links: Partial<JoinLink>[] }>({ action: 'list-links' });
      setLinks(res.links.map((l) => ({
        code: l.code ?? '',
        groupId: l.groupId ?? null,
        label: l.label ?? null,
        maxMates: l.maxMates ?? MAX_MATES,
        maxJoins: l.maxJoins ?? null,
        partyLocked: !!l.partyLocked,
        joins: l.joins ?? 0,
      })));
      setLimits(res.available && res.limits === true);
      setAvailable(res.available);
      // Older function versions don't send labels: treat that as no labels yet
      setLabels(res.available && res.labels === true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the join links.');
      setLinks([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Parties to start people in: any party works, closed ones too (the Admin is choosing)
  const partyOptions = groupsAvailable ? [...groups].sort((a, b) => a.name.localeCompare(b.name)) : [];
  const showParties = available && partyOptions.length > 0;
  const canAdd = available || (links?.length ?? 0) === 0;
  const partyName = (groupId: string | null) => groups.find((g) => g.id === groupId)?.name;
  const titleOf = (link: JoinLink) => link.label || partyName(link.groupId) || 'Join link';

  const openAdd = () => {
    setForm({ original: null, label: '', code: '', groupId: '', maxMates: MAX_MATES, maxJoins: '', partyLocked: false });
    setError('');
    setNotice('');
  };
  const openEdit = (link: JoinLink) => {
    setForm({
      original: link.code,
      label: link.label ?? '',
      code: link.code,
      groupId: link.groupId ?? '',
      maxMates: link.maxMates,
      maxJoins: link.maxJoins ? String(link.maxJoins) : '',
      partyLocked: link.partyLocked,
    });
    setError('');
    setNotice('');
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const code = form.code.trim().toLowerCase();
    const groupId = form.groupId || null;
    const label = form.label.trim();
    const link = links?.find((l) => l.code === form.original);
    const maxJoinsNumber = Math.floor(Number(form.maxJoins));
    const maxJoins = form.maxJoins.trim() && maxJoinsNumber > 0 ? maxJoinsNumber : null;
    // Sent only once the function and SQL know about them
    const limitFields = limits
      ? { maxMates: form.maxMates, maxJoins, partyLocked: form.partyLocked && !!groupId }
      : {};
    const limitsChanged = limits && !!link && (
      form.maxMates !== link.maxMates || maxJoins !== link.maxJoins || (form.partyLocked && !!groupId) !== link.partyLocked
    );
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!link) {
        await callPlayersFunction({ action: 'add-link', code, groupId, label, ...limitFields });
        setNotice('Link added. Copy it and share it in your group chat.');
      } else if (code !== link.code) {
        // A new code: add it with the same details, then drop the old one (the old link stops working)
        if (available) {
          await callPlayersFunction({ action: 'add-link', code, groupId, label, fromCode: link.code, ...limitFields });
          await callPlayersFunction({ action: 'remove-link', code: link.code });
        } else {
          // One link only until supabase-add-join-links.sql: clear the old code first
          await callPlayersFunction({ action: 'remove-link', code: link.code });
          await callPlayersFunction({ action: 'add-link', code, groupId: null });
        }
        setNotice(`Code changed to "${code}". Share the new link: the old one no longer works.`);
      } else if (groupId !== link.groupId || label !== (link.label ?? '') || limitsChanged) {
        await callPlayersFunction({ action: 'update-link', code: link.code, groupId, label, ...limitFields });
        if (limitsChanged && link.joins > 0) {
          setNotice(`Saved. The new rules apply to the ${link.joins} ${link.joins === 1 ? 'person' : 'people'} who already joined with it too.`);
        }
      }
      setForm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the link.');
    } finally {
      setBusy(false);
      await load();
    }
  };

  const remove = async (link: JoinLink) => {
    if (!window.confirm(`Remove "${titleOf(link)}"? Nobody new can join with it. Logins already made keep working.`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await callPlayersFunction({ action: 'remove-link', code: link.code });
      setForm(null);
      setNotice(`Removed "${titleOf(link)}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the link.');
    } finally {
      setBusy(false);
      await load();
    }
  };

  const copy = async (code: string) => {
    const url = joinLinkFor(code);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(code);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      window.prompt('Copy this link:', url);
    }
  };

  const renderForm = (link?: JoinLink) => {
    if (!form) return null;
    const codeChanged = !!link && form.code.trim().toLowerCase() !== link.code;
    return (
      <form onSubmit={save} className="join-link-form rounded-lg border-2 border-primary-200 bg-primary-50/40 p-3 sm:p-4 space-y-3">
        <p className="font-bold text-gray-800">{link ? `Edit ${titleOf(link)}` : 'New join link'}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {labels && (
            <label className="block">
              <span className="block text-xs font-semibold text-gray-700 mb-1">Name <span className="font-normal text-gray-500">(just for you)</span></span>
              <input
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="e.g. Netball team"
                maxLength={40}
                className={inputClass}
                autoFocus
              />
            </label>
          )}
          <label className="block">
            <span className="block text-xs font-semibold text-gray-700 mb-1">Code <span className="font-normal text-gray-500">(goes in the link)</span></span>
            <input
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="e.g. netball-2027"
              autoCapitalize="none"
              autoComplete="off"
              minLength={4}
              required
              className={inputClass}
              autoFocus={!labels}
            />
          </label>
          {showParties && (
            <label className="block sm:col-span-2">
              <span className="block text-xs font-semibold text-gray-700 mb-1">New players start in</span>
              <select value={form.groupId} onChange={(e) => setForm({ ...form, groupId: e.target.value })} required className={`join-link-party-select ${inputClass}`}>
                <option value="" disabled>Choose a party</option>
                {partyOptions.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          )}
          {available && partyOptions.length === 0 && (
            <p className="join-link-no-parties sm:col-span-2 text-sm text-amber-800">
              Every link needs a party for people to start in, and there aren't any yet. Make one under Manage parties first.
            </p>
          )}
          {limits && (
            <>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-700 mb-1">Mates they can add <span className="font-normal text-gray-500">(besides themselves)</span></span>
                <select
                  value={form.maxMates}
                  onChange={(e) => setForm({ ...form, maxMates: Number(e.target.value) })}
                  className={`join-link-max-mates ${inputClass}`}
                >
                  <option value={0}>None, just themselves</option>
                  {Array.from({ length: MAX_MATES }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>{n === MAX_MATES ? `${n} (the usual)` : n}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-700 mb-1">Most people who can join <span className="font-normal text-gray-500">(empty = no limit)</span></span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={form.maxJoins}
                  onChange={(e) => setForm({ ...form, maxJoins: e.target.value })}
                  placeholder="No limit"
                  className={`join-link-max-joins ${inputClass}`}
                />
              </label>
              {form.maxMates < MAX_MATES && (
                <p className="join-link-idle sm:col-span-2 text-xs text-gray-600">
                  Anyone who joins with this link and picks fewer than 2 songs in 6 hours is removed, which frees their spot. They can't add missing songs.
                </p>
              )}
              {form.groupId && (
                <label className="join-link-lock sm:col-span-2 flex items-start gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.partyLocked}
                    onChange={(e) => setForm({ ...form, partyLocked: e.target.checked })}
                    className="accent-primary-500 mt-0.5"
                  />
                  <span>
                    <span className="font-semibold text-gray-800">Keep them in this party</span>
                    <span className="block text-xs text-gray-600">
                      They can't join, leave or make other parties, and don't see the Parties panel. You can still move their mates.
                    </span>
                  </span>
                </label>
              )}
              {!link && (
                <p className="sm:col-span-2 text-xs text-gray-500">
                  Sharing it publicly (say on Facebook)? Set mates to none, keep them in the party and set a join limit.
                </p>
              )}
            </>
          )}
        </div>
        {limits && link && link.joins > 0 && (form.maxMates !== link.maxMates || (form.partyLocked && !!form.groupId) !== link.partyLocked) && (
          <p className="text-xs text-amber-700">
            The new mates and party rules also apply to the {link.joins} {link.joins === 1 ? 'person' : 'people'} who already joined with this link.
          </p>
        )}
        {codeChanged && (
          <p className="text-xs text-amber-700">The old link stops working once you save. Logins already made keep working.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={busy || form.code.trim().length < 4 || (available && !form.groupId)}
            className="px-4 py-2 rounded-lg bg-primary-500 text-white font-bold hover:bg-primary-600 disabled:opacity-50"
          >
            {busy ? 'Saving…' : link ? 'Save' : 'Add link'}
          </button>
          <button type="button" onClick={() => setForm(null)} className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 font-semibold">
            Cancel
          </button>
          {link && (
            <button
              type="button"
              onClick={() => remove(link)}
              disabled={busy}
              className="ml-auto px-3 py-2 rounded-lg text-red-700 hover:bg-red-50 font-semibold disabled:opacity-50"
            >
              <Icon name="trash" /> Remove
            </button>
          )}
        </div>
      </form>
    );
  };

  return (
    <section className="players-join-links bg-white rounded-lg shadow-md p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3 mb-1">
        <h2 className="text-xl font-bold text-gray-800">Join links</h2>
        {canAdd && !form && (
          <button onClick={openAdd} className="join-links-add shrink-0 px-4 py-2 bg-primary-500 text-white font-bold rounded-lg hover:bg-primary-600 text-sm">
            + New link
          </button>
        )}
      </div>
      <p className="text-sm text-gray-600 mb-4">
        People make their own login with a link. They start in the link's party{limits ? '. Each link can also limit how many mates they add, how many people join, and keep them in its party.' : ' (they can still join or leave parties).'}
        {onManageParties && (
          <>
            {' '}
            <button type="button" onClick={onManageParties} className="players-manage-parties underline font-semibold text-primary-600">
              {partyOptions.length ? 'Manage parties' : 'Make a party first'}
            </button>
          </>
        )}
      </p>

      {error && <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">{error}</div>}
      {notice && <div className="mb-3 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700">{notice}</div>}

      {form && form.original === null && <div className="mb-3">{renderForm()}</div>}

      {links === null ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : links.length === 0 ? (
        !form && <p className="text-sm text-gray-500">Joining is off until you add a link.</p>
      ) : (
        <ul className="join-links-list space-y-3">
          {links.map((link) => (
            <li key={link.code} className="join-link-card">
              {form?.original === link.code ? renderForm(link) : (
                <div className="rounded-lg border border-gray-200 p-3 sm:p-4">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="join-link-title font-bold text-gray-800 truncate">{titleOf(link)}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className={`join-link-party rounded-full px-2 py-0.5 font-semibold ${link.groupId ? 'bg-primary-100 text-primary-700' : 'bg-red-50 text-red-700'}`}>
                          {partyName(link.groupId) ?? (link.groupId || !available ? 'No party' : 'Needs a party: nobody can join until you choose one')}
                        </span>
                        {limits && link.maxMates < MAX_MATES && (
                          <span className="join-link-limit rounded-full px-2 py-0.5 font-semibold bg-amber-50 text-amber-800">
                            {link.maxMates === 0 ? 'Just themselves' : `Up to ${link.maxMates} ${link.maxMates === 1 ? 'mate' : 'mates'}`}
                          </span>
                        )}
                        {limits && link.partyLocked && link.groupId && (
                          <span className="join-link-locked rounded-full px-2 py-0.5 font-semibold bg-amber-50 text-amber-800">
                            <Icon name="lock" size="1em" /> Stays in party
                          </span>
                        )}
                        {limits && (link.joins > 0 || link.maxJoins !== null) && (
                          <span className={`join-link-joins rounded-full px-2 py-0.5 font-semibold ${
                            link.maxJoins !== null && link.joins >= link.maxJoins ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'
                          }`}>
                            {link.maxJoins !== null
                              ? `${link.joins} of ${link.maxJoins} joined${link.joins >= link.maxJoins ? ' (full)' : ''}`
                              : `${link.joins} joined`}
                          </span>
                        )}
                        <span className="join-link-code text-gray-500">code <span className="font-mono">{link.code}</span></span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEdit(link)}
                      className="join-link-edit shrink-0 p-2 rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                      aria-label={`Edit ${titleOf(link)}`}
                      title="Edit name, code, party or limits"
                    >
                      <Icon name="edit" size="1.15em" />
                    </button>
                  </div>
                  <div className="mt-3 flex items-stretch gap-2 text-sm">
                    <code className="join-link-url flex-1 min-w-0 bg-gray-100 rounded-lg px-2 py-2 truncate">{joinLinkFor(link.code)}</code>
                    <button onClick={() => copy(link.code)} className="join-link-copy shrink-0 px-3 rounded-lg bg-gray-100 hover:bg-gray-200 font-semibold">
                      {copied === link.code ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {!available && (
        <p className="mt-3 text-xs text-gray-500">
          Run <code>supabase-add-join-links.sql</code> to have more than one link and give each link a party.
        </p>
      )}
      {available && labels && !limits && (
        <p className="mt-3 text-xs text-gray-500">
          Run <code>supabase-add-restricted-links.sql</code> to limit mates, joins and parties per link.
        </p>
      )}
      {available && !labels && (
        <p className="mt-3 text-xs text-gray-500">
          Run <code>supabase-add-join-link-labels.sql</code> to give each link a name.
        </p>
      )}
    </section>
  );
};
