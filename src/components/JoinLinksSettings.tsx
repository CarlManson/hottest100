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
}

/** The link form: a new link, or changes to the link with code `original` */
interface LinkForm {
  original: string | null;
  label: string;
  code: string;
  groupId: string;
}

const joinLinkFor = (code: string) =>
  `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(code)}`;

const inputClass = 'w-full p-2 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none bg-white';

/**
 * Settings → Players → Join links (Admin only). Each link has a code, an optional label and an
 * optional party that new players start in. All through the `players` edge function, since the
 * codes are server-only (join_codes has no public policies).
 */
export const JoinLinksSettings: React.FC<{ onManageParties?: () => void }> = ({ onManageParties }) => {
  const { groups, groupsAvailable } = useApp();
  const [links, setLinks] = useState<JoinLink[] | null>(null);
  // False until supabase-add-join-links.sql is run: one link, no party
  const [available, setAvailable] = useState(true);
  // False until supabase-add-join-link-labels.sql is run
  const [labels, setLabels] = useState(true);
  const [form, setForm] = useState<LinkForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await callPlayersFunction<{ available: boolean; labels?: boolean; links: JoinLink[] }>({ action: 'list-links' });
      setLinks(res.links.map((l) => ({ ...l, label: l.label ?? null })));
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
    setForm({ original: null, label: '', code: '', groupId: '' });
    setError('');
    setNotice('');
  };
  const openEdit = (link: JoinLink) => {
    setForm({ original: link.code, label: link.label ?? '', code: link.code, groupId: link.groupId ?? '' });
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
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!link) {
        await callPlayersFunction({ action: 'add-link', code, groupId, label });
        setNotice('Link added. Copy it and share it in your group chat.');
      } else if (code !== link.code) {
        // A new code: add it with the same details, then drop the old one (the old link stops working)
        if (available) {
          await callPlayersFunction({ action: 'add-link', code, groupId, label });
          await callPlayersFunction({ action: 'remove-link', code: link.code });
        } else {
          // One link only until supabase-add-join-links.sql: clear the old code first
          await callPlayersFunction({ action: 'remove-link', code: link.code });
          await callPlayersFunction({ action: 'add-link', code, groupId: null });
        }
        setNotice(`Code changed to "${code}". Share the new link: the old one no longer works.`);
      } else if (groupId !== link.groupId || label !== (link.label ?? '')) {
        await callPlayersFunction({ action: 'update-link', code: link.code, groupId, label });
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
              <select value={form.groupId} onChange={(e) => setForm({ ...form, groupId: e.target.value })} className={inputClass}>
                <option value="">No party</option>
                {partyOptions.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          )}
        </div>
        {codeChanged && (
          <p className="text-xs text-amber-700">The old link stops working once you save. Logins already made keep working.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={busy || form.code.trim().length < 4}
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
        People make their own login with a link. Give it a party and they start in it (they can still join or leave parties).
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
                        <span className={`join-link-party rounded-full px-2 py-0.5 font-semibold ${link.groupId ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-gray-600'}`}>
                          {partyName(link.groupId) ?? 'No party'}
                        </span>
                        <span className="join-link-code text-gray-500">code <span className="font-mono">{link.code}</span></span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEdit(link)}
                      className="join-link-edit shrink-0 p-2 rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                      aria-label={`Edit ${titleOf(link)}`}
                      title="Edit name, code or party"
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
      {available && !labels && (
        <p className="mt-3 text-xs text-gray-500">
          Run <code>supabase-add-join-link-labels.sql</code> to give each link a name.
        </p>
      )}
    </section>
  );
};
