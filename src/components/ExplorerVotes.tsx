import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import type { FamilyMember, Song } from '../types';
import { voteChanges } from '../utils/explorerList';
import { WINNER_PICK_BONUS } from '../utils/scoring';
import { ExplorerSheet } from './ExplorerSheet';
import { Icon } from './icons/Icon';

interface Props {
  /** The ten (or fewer), best first */
  ten: string[];
  songById: Map<string, Song>;
  /** Mates this login can pick for */
  mates: FamilyMember[];
  startOn?: string;
  onClose: () => void;
}

const SongLines: React.FC<{ title: string; ids: string[]; songById: Map<string, Song>; kind: 'in' | 'out' }> = ({ title, ids, songById, kind }) =>
  ids.length === 0 ? null : (
    <div className={`explorer-changes is-${kind}`}>
      <p className="explorer-changes-title">{title}</p>
      <ul>
        {ids.map((id) => {
          const song = songById.get(id);
          return <li key={id}><Icon name={kind === 'in' ? 'plus' : 'close'} /> <span><strong>{song?.title ?? 'A song no longer in the list'}</strong>{song && ` ${song.artist}`}</span></li>;
        })}
      </ul>
    </div>
  );

/** "Make these my votes": shows what goes in and what comes out, and changes nothing until it's confirmed */
export const ExplorerVotes: React.FC<Props> = ({ ten, songById, mates, startOn, onClose }) => {
  const { setMateVotes, setWinnerPick, winnerPickAvailable } = useApp();
  const [mateId, setMateId] = useState(startOn ?? mates[0]?.id ?? '');
  const [tipTop, setTipTop] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState<{ name: string; count: number; tipFailed: boolean } | null>(null);

  const mate = mates.find((m) => m.id === mateId);
  const votes = mate ? [...mate.votes].sort((a, b) => a.rank - b.rank).map((v) => v.songId) : [];
  const { goingIn, comingOut, staying } = voteChanges(ten, votes);
  const first = songById.get(ten[0]);
  const canTip = winnerPickAvailable && !!mate && !mate.winnerSongId && !!first;

  const send = async () => {
    if (!mate) return;
    setSending(true);
    setError('');
    try {
      await setMateVotes(mate.id, ten);
      let tipFailed = false;
      if (canTip && tipTop) await setWinnerPick(mate.id, ten[0]).catch(() => { tipFailed = true; });
      setSentTo({ name: mate.name, count: ten.length, tipFailed });
    } catch (err) {
      setError(/row-level security/.test((err as { message?: string })?.message ?? '')
        ? 'These picks can\'t be changed. They lock when the countdown starts.'
        : 'That didn\'t go through, so the picks are unchanged. Try again.');
    } finally {
      setSending(false);
    }
  };

  if (sentTo) {
    return (
      <ExplorerSheet title="Votes updated" onClose={onClose}>
        <p className="explorer-sent" role="status">
          <Icon name="success" /> {sentTo.name} now has {sentTo.count === 10 ? 'all 10 picks in' : `${sentTo.count} of 10 picks in`}.
        </p>
        {sentTo.tipFailed && <p className="explorer-error" role="alert">The winner tip didn't save. Add it on Mates &amp; Picks.</p>}
        <p className="explorer-paste-hint">Your list stays as it is. If you change your top ten later, send it again.</p>
        <div className="explorer-sheet-actions">
          <a href="#voting" className="explorer-secondary">See them on Mates &amp; Picks</a>
          <button type="button" className="explorer-cta" onClick={onClose}>Done</button>
        </div>
      </ExplorerSheet>
    );
  }

  return (
    <ExplorerSheet title="Make these my votes" onClose={onClose}>
      {mates.length === 0 ? (
        <>
          <p className="explorer-paste-hint">You're not on the mates list yet. Add yourself on Mates &amp; Picks, then come back to send your ten.</p>
          <a href="#voting" className="explorer-cta">Go to Mates &amp; Picks</a>
        </>
      ) : (
        <>
          {mates.length > 1 ? (
            <label className="explorer-votes-mate">
              <span>Votes for</span>
              <select value={mateId} onChange={(e) => { setMateId(e.target.value); setError(''); }}>
                {mates.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.votes.length} of 10)</option>)}
              </select>
            </label>
          ) : (
            <p className="explorer-votes-for">Votes for <strong>{mate?.name}</strong></p>
          )}
          {goingIn.length + comingOut.length === 0 ? (
            <p className="explorer-paste-hint">Same songs as {mate?.name}'s picks now. Sending them only updates the order.</p>
          ) : (
            <>
              <SongLines title={`Going in (${goingIn.length})`} ids={goingIn} songById={songById} kind="in" />
              <SongLines title={`Coming out (${comingOut.length})`} ids={comingOut} songById={songById} kind="out" />
              {staying.length > 0 && <p className="explorer-paste-hint">{staying.length} already {staying.length === 1 ? 'a pick' : 'picks'} and staying.</p>}
            </>
          )}
          {ten.length < 10 && <p className="explorer-paste-warning">That's {ten.length} of 10 picks. You can add the rest any time before the countdown.</p>}
          {canTip && first && (
            <label className="explorer-tip">
              <input type="checkbox" checked={tipTop} onChange={(e) => setTipTop(e.target.checked)} />
              <span><Icon name="crown" /> Also tip <strong>{first.title}</strong> to finish #1, for +{WINNER_PICK_BONUS} if it does</span>
            </label>
          )}
          {error && <p className="explorer-error" role="alert">{error}</p>}
          <div className="explorer-sheet-actions">
            <button type="button" className="explorer-secondary" onClick={onClose}>Not yet</button>
            <button type="button" className="explorer-cta" disabled={sending || !mate} onClick={() => void send()}>
              {sending ? 'Sending…' : 'Send votes'}
            </button>
          </div>
        </>
      )}
    </ExplorerSheet>
  );
};
