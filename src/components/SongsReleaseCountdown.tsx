import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { SONGS_RELEASE_AT, formatTimeUntil } from '../utils/songsRelease';

/**
 * Text-only countdown to the song list being added, for signed-in Admin/Host only.
 * Hides itself once songs exist or the time has passed.
 */
export const SongsReleaseCountdown: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { songs } = useApp();
  const { isSignedIn } = useAuth();
  const [now, setNow] = useState(() => Date.now());
  const remaining = SONGS_RELEASE_AT.getTime() - now;
  const visible = isSignedIn && songs.length === 0 && remaining > 0;

  useEffect(() => {
    if (!visible) return;
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [visible]);

  if (!visible) return null;
  return (
    <p className={`songs-release-countdown text-sm font-semibold ${className}`}>
      Songs added in {formatTimeUntil(remaining)}
    </p>
  );
};
