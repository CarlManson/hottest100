import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { PasswordInput } from './PasswordInput';
import { MAX_MATE_NAME_LENGTH } from '../utils/mateName';
import { callPlayersFunction, MIN_PASSWORD_LENGTH, suggestUsername, USERNAME_PATTERN } from '../utils/auth';

interface JoinModalProps {
  /** From a join link (?join=CODE): filled in and tucked away */
  initialCode?: string;
  onClose: () => void;
  /** Signed in as the new player. groupId: the party their link put them in */
  onJoined: (groupId: string | null) => void;
  onLoginInstead: () => void;
}

const inputClass = 'w-full px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-primary-500 focus:outline-none transition';

/** New players make their own login: the group's join code, their name, a username and a password. No email. */
export const JoinModal: React.FC<JoinModalProps> = ({ initialCode = '', onClose, onJoined, onLoginInstead }) => {
  const { signIn } = useAuth();
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);
  // A code from the link stays hidden, unless the server turns it down (an old link, or the
  // code was changed since): then the box shows so it can be fixed without leaving.
  const [showCode, setShowCode] = useState(!initialCode);
  const codeFromLink = !showCode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = username.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(cleanUsername)) {
      return setError('Usernames are 2 to 20 letters or numbers (dots, dashes and underscores are fine too).');
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return setError(`Passwords need at least ${MIN_PASSWORD_LENGTH} characters.`);
    }
    if (password !== confirm) return setError("Those passwords don't match.");
    setJoining(true);
    setError('');
    try {
      const res = await callPlayersFunction<{ groupId?: string | null }>({ action: 'join', code, name, username: cleanUsername, password });
      const signInError = await signIn(cleanUsername, password);
      if (signInError) throw new Error(signInError);
      onJoined(res.groupId ?? null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not join. Please try again.';
      if (/join code isn't right/i.test(message)) {
        if (codeFromLink) setCode('');
        setShowCode(true);
        setError(codeFromLink
          ? "The code in your link doesn't work any more. Type in the latest code from whoever runs your Fairest 100."
          : message);
      } else {
        setError(message);
      }
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="join-modal fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 sm:p-8 max-h-[95vh] overflow-y-auto">
        <h3 className="text-2xl font-bold mb-2 text-gray-800">Join the game</h3>
        <p className="text-gray-600 mb-5 text-sm sm:text-base">
          Make your own login to pick your songs. No email needed, just a username and password you'll remember.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!codeFromLink && (
            <div>
              <label htmlFor="join-code" className="block text-sm font-semibold text-gray-700 mb-1">Join code</label>
              <input id="join-code" value={code} onChange={(e) => setCode(e.target.value)} className={inputClass}
                placeholder="From whoever runs your Fairest 100" autoCapitalize="none" autoComplete="off" required autoFocus={!initialCode} />
            </div>
          )}
          <div>
            <label htmlFor="join-name" className="block text-sm font-semibold text-gray-700 mb-1">Your name</label>
            <input
              id="join-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!usernameEdited) setUsername(suggestUsername(e.target.value));
              }}
              className={inputClass}
              placeholder="As it shows on the leaderboard"
              maxLength={MAX_MATE_NAME_LENGTH}
              autoComplete="nickname"
              required
              autoFocus={codeFromLink}
            />
          </div>
          <div>
            <label htmlFor="join-username" className="block text-sm font-semibold text-gray-700 mb-1">Username</label>
            <input
              id="join-username"
              value={username}
              onChange={(e) => { setUsername(e.target.value.toLowerCase()); setUsernameEdited(true); }}
              className={inputClass}
              placeholder="What you'll log in with"
              autoCapitalize="none"
              autoComplete="username"
              maxLength={20}
              required
            />
          </div>
          <div>
            <label htmlFor="join-password" className="block text-sm font-semibold text-gray-700 mb-1">Password</label>
            <PasswordInput
              id="join-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              shown={showPassword}
              onShownChange={setShowPassword}
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
              autoComplete="new-password"
              aria-describedby="join-password-tip"
              required
            />
            <p id="join-password-tip" className="mt-1 text-sm text-gray-600">Don't use your normal password. Make up a new one just for here.</p>
          </div>
          <div>
            <label htmlFor="join-password-again" className="block text-sm font-semibold text-gray-700 mb-1">Retype password</label>
            <PasswordInput
              id="join-password-again"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              shown={showPassword}
              onShownChange={setShowPassword}
              placeholder="Same password again"
              autoComplete="new-password"
              required
            />
          </div>

          {error && (
            <div className="bg-red-50 border-2 border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm" role="alert">{error}</div>
          )}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={joining}
              className="flex-1 bg-gradient-to-r from-primary-500 to-secondary-500 text-white font-bold py-3 px-6 rounded-lg hover:from-primary-600 hover:to-secondary-600 transition shadow-lg disabled:opacity-60"
            >
              {joining ? 'Joining…' : 'Join'}
            </button>
            <button type="button" onClick={onClose} className="flex-1 bg-gray-300 text-gray-700 py-3 rounded-lg hover:bg-gray-400 transition font-bold">
              Cancel
            </button>
          </div>
          <p className="text-sm text-gray-600 text-center">
            Already joined?{' '}
            <button type="button" onClick={onLoginInstead} className="underline font-semibold text-primary-600">Log in</button>
          </p>
        </form>
      </div>
    </div>
  );
};
