import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import type { FamilyMember, Song } from '../types';
import { mergeChoices, picksOf, sameIds, TEN, voteChanges } from '../utils/explorerList';
import { WINNER_PICK_BONUS } from '../utils/scoring';
import { ExplorerMate, ExplorerWays } from './ExplorerMate';
import { ExplorerSheet } from './ExplorerSheet';
import { SongArtwork } from './SongArtwork';
import { Icon } from './icons/Icon';

interface Props {
  /** The ten (or fewer), best first */
  ten: string[];
  /** All of My list, best first */
  ranked: string[];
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

/** Adding to someone's picks: theirs and the best of My list, ticked up to ten */
const MergeTicks: React.FC<{ choices: string[]; ticked: string[]; votes: string[]; songById: Map<string, Song>; onChange: (ids: string[]) => void }> = ({ choices, ticked, votes, songById, onChange }) => {
  const full = ticked.length >= TEN;
  return (
    <div className="explorer-merge">
      <p className="explorer-merge-count" role="status"><strong>{ticked.length} of 10</strong> {full ? 'Untick one to make room for another' : 'Tick the ones to keep or add'}</p>
      <ul className="explorer-paste-list">
        {choices.map((id) => {
          const song = songById.get(id);
          const on = ticked.includes(id);
          if (!song) return null;
          return (
            <li key={id} className={`explorer-paste-row${!on && full ? ' is-waiting' : ''}`}>
              <label className="explorer-paste-label">
                <input type="checkbox" checked={on} disabled={!on && full} onChange={() => onChange(choices.filter((x) => (x === id ? !on : ticked.includes(x))))} />
                <span className="explorer-song-text">
                  <span className="explorer-song-title">{song.title}</span>
                  <span className="explorer-song-artist">{song.artist}</span>
                </span>
              </label>
              <span className={`explorer-brought-tag${votes.includes(id) ? '' : ' is-new'}`}>{votes.includes(id) ? 'Picked now' : 'My list'}</span>
              <SongArtwork song={song} className="w-9 h-9 rounded" />
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/** Sends My list's ten to a mate's picks, all of them or added to what's there: shows what goes in and what comes out, and changes nothing until it's confirmed */
export const ExplorerVotes: React.FC<Props> = ({ ten, ranked, songById, mates, startOn, onClose }) => {
  const { setMateVotes, setWinnerPick, winnerPickAvailable } = useApp();
  const [mateId, setMateId] = useState(startOn ?? mates[0]?.id ?? '');
  const [way, setWay] = useState<'replace' | 'add'>('replace');
  /** Ticks someone has changed, for one mate's picks as they were then */
  const [ticks, setTicks] = useState<{ on: string; ids: string[] } | null>(null);
  const [tipTop, setTipTop] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState<{ name: string; count: number; tipFailed: boolean } | null>(null);

  const mate = mates.find((m) => m.id === mateId);
  const votes = picksOf(mate);
  const { goingIn, comingOut, staying } = voteChanges(ten, votes);
  // With nothing to lose or nothing new, adding and replacing come to the same thing
  const canAdd = goingIn.length > 0 && comingOut.length > 0;
  const adding = canAdd && way === 'add';
  const { choices, start } = mergeChoices(ranked, votes);
  const ticksOn = `${mateId}:${votes.join()}`;
  const ticked = ticks?.on === ticksOn ? ticks.ids : start;
  const sendIds = adding ? ticked : ten;
  const first = songById.get(ten[0]);
  const canTip = winnerPickAvailable && !!mate && !mate.winnerSongId && !!first && sendIds.includes(ten[0]);

  const send = async () => {
    if (!mate) return;
    setSending(true);
    setError('');
    try {
      await setMateVotes(mate.id, sendIds);
      let tipFailed = false;
      if (canTip && tipTop) await setWinnerPick(mate.id, ten[0]).catch(() => { tipFailed = true; });
      setSentTo({ name: mate.name, count: sendIds.length, tipFailed });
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
    <ExplorerSheet title={mates.length > 1 ? 'Send to picks' : 'Make these my votes'} onClose={onClose}>
      {ten.length === 0 ? (
        <>
          <p className="explorer-paste-hint">My list is empty. Save some songs first, then send your ten.</p>
          <div className="explorer-sheet-actions"><button type="button" className="explorer-cta" onClick={onClose}>Find songs</button></div>
        </>
      ) : mates.length === 0 ? (
        <>
          <p className="explorer-paste-hint">You're not on the mates list yet. Add yourself on Mates &amp; Picks, then come back to send your ten.</p>
          <a href="#voting" className="explorer-cta">Go to Mates &amp; Picks</a>
        </>
      ) : (
        <>
          {mate && <ExplorerMate label="Changing picks for" mates={mates} mate={mate} onChange={(id) => { setMateId(id); setError(''); }} />}
          {canAdd && (
            <ExplorerWays<'replace' | 'add'>
              label="How to send them"
              value={way}
              onChange={setWay}
              ways={[
                { value: 'replace', title: `Replace ${mate?.name}'s picks`, hint: ten.length < TEN ? `Your ${ten.length} go in, everything else comes out` : 'Your ten go in, everything else comes out' },
                { value: 'add', title: `Add to ${mate?.name}'s picks`, hint: 'Keep what you like from both, up to ten' },
              ]}
            />
          )}
          {adding ? (
            <MergeTicks choices={choices} ticked={ticked} votes={votes} songById={songById} onChange={(ids) => setTicks({ on: ticksOn, ids })} />
          ) : goingIn.length + comingOut.length === 0 ? (
            <p className="explorer-paste-hint">{sameIds(ten, votes) ? `${mate?.name}'s picks match your ten already.` : `Same songs as ${mate?.name}'s picks now. Sending them only updates the order.`}</p>
          ) : (
            <>
              <SongLines title={`Going in (${goingIn.length})`} ids={goingIn} songById={songById} kind="in" />
              <SongLines title={`Coming out (${comingOut.length})`} ids={comingOut} songById={songById} kind="out" />
              {staying.length > 0 && <p className="explorer-paste-hint">{staying.length} already {staying.length === 1 ? 'a pick' : 'picks'} and staying.</p>}
            </>
          )}
          {!adding && ten.length < 10 && <p className="explorer-paste-warning">That's {ten.length} of 10 picks. You can add the rest any time before the countdown.</p>}
          {canTip && first && (
            <label className="explorer-tip">
              <input type="checkbox" checked={tipTop} onChange={(e) => setTipTop(e.target.checked)} />
              <span><Icon name="crown" /> Also tip <strong>{first.title}</strong> to finish #1, for +{WINNER_PICK_BONUS} if it does</span>
            </label>
          )}
          {error && <p className="explorer-error" role="alert">{error}</p>}
          <div className="explorer-sheet-actions">
            <button type="button" className="explorer-secondary" onClick={onClose}>Not yet</button>
            <button type="button" className="explorer-cta" disabled={sending || !mate || sendIds.length === 0 || (sameIds(sendIds, votes) && !(canTip && tipTop))} onClick={() => void send()}>
              {sending ? 'Sending…' : votes.length === 0 ? `Send to ${mate?.name}` : adding ? `Update ${mate?.name}'s picks` : `Replace ${mate?.name}'s picks`}
            </button>
          </div>
        </>
      )}
    </ExplorerSheet>
  );
};
