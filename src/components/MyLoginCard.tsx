import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { MIN_PASSWORD_LENGTH } from '../utils/auth';

/** A player's own login: their username and a password change (no email, so no reset link) */
export const MyLoginCard: React.FC = () => {
  const { username, changePassword } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      return setMessage({ ok: false, text: `Use at least ${MIN_PASSWORD_LENGTH} characters.` });
    }
    if (password !== confirm) return setMessage({ ok: false, text: "Those passwords don't match." });
    setSaving(true);
    const error = await changePassword(password);
    setSaving(false);
    if (error) return setMessage({ ok: false, text: error });
    setMessage({ ok: true, text: 'Password changed.' });
    setPassword('');
    setConfirm('');
    setOpen(false);
  };

  return (
    <div className="my-login-card bg-white rounded-xl shadow-lg p-4 sm:p-6 mb-4 sm:mb-6 border-2 border-primary-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold text-gray-800">Your login</h3>
          <p className="text-sm text-gray-600">
            Username <strong className="my-login-username">{username}</strong>. Forgot your password? Ask whoever runs your Fairest 100 to reset it.
          </p>
        </div>
        {!open && (
          <button
            type="button"
            onClick={() => { setOpen(true); setMessage(null); }}
            className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 font-semibold text-sm"
          >
            Change password
          </button>
        )}
      </div>
      {open && (
        <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="block">
            <span className="block text-xs font-semibold text-gray-700 mb-1">New password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full p-2 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none"
              required
            />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-gray-700 mb-1">Type it again</span>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              className="w-full p-2 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none"
              required
            />
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="px-4 py-2 bg-primary-500 text-white font-bold rounded-lg hover:bg-primary-600 disabled:opacity-60">
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-lg hover:bg-gray-300">
              Cancel
            </button>
          </div>
        </form>
      )}
      {message && (
        <p className={`mt-2 text-sm ${message.ok ? 'text-green-700' : 'text-red-600'}`} role="status">{message.text}</p>
      )}
    </div>
  );
};
