import React, { useEffect, useState } from 'react';
import type { Song } from '../types';
import { listAsText } from '../utils/explorerList';
import { Icon } from './icons/Icon';

/**
 * Copies the ranked list as plain text, for a message or to have beside you on triple j's voting page.
 * `small` is the one at the top of the panel; `main` is the big button under a visitor's list, who has no votes to send it to.
 */
export const ExplorerCopy: React.FC<{ songs: Song[]; look: 'small' | 'main' | 'plain' }> = ({ songs, look }) => {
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
    <button
      type="button"
      className={look === 'main' ? 'explorer-cta' : `explorer-secondary${look === 'small' ? ' is-small' : ''}`}
      aria-label={look === 'small' && !result ? 'Copy my list' : undefined}
      onClick={() => void copy()}
    >
      <span role="status">
        {result === 'failed' ? (look === 'small' ? 'Blocked' : 'Your browser blocked the copy')
          : result === 'copied' ? <><Icon name="check" /> Copied</>
          : look === 'small' ? 'Copy' : 'Copy my list'}
      </span>
    </button>
  );
};
