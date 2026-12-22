import React, { useEffect, useState } from 'react';
import type { Song } from '../types';
import { listAsText } from '../utils/explorerList';
import { Icon } from './icons/Icon';

/** Copies the ranked list as plain text, for a message or to have beside you on triple j's voting page */
export const ExplorerCopy: React.FC<{ songs: Song[] }> = ({ songs }) => {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), result === 'copied' ? 2000 : 6000);
    return () => window.clearTimeout(timer);
  }, [result]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(listAsText(songs));
      setResult('copied');
    } catch {
      setResult('failed');
    }
  };

  return (
    <div className="explorer-copy">
      <span role="status">{result === 'failed' ? 'Your browser blocked the copy.' : result === 'copied' ? <><Icon name="check" /> Copied</> : ''}</span>
      <button type="button" className="explorer-link" onClick={() => void copy()}>Copy my list</button>
    </div>
  );
};
