import React, { useEffect, useRef, useState } from 'react';
import { useAutoPlay } from '../hooks/useAutoPlay';
import { useSwipeAway } from '../hooks/useSwipeAway';
import type { Song } from '../types';
import { onPreviewEnded, playPreview, stopPreview } from '../utils/previewPlayer';
import { ExplorerHowTo } from './ExplorerHowTo';
import { ExplorerStage, StageArt, StageSongText } from './ExplorerStage';
import { Icon } from './icons/Icon';

interface Props {
  /** Songs to go through, in the order they're shown on the page: new ones, then ones skipped before. Taken once, when this opens */
  songs: Song[];
  /** How many of them are new */
  newCount: number;
  /** e.g. "Aussie", when the page is filtered */
  only?: string;
  unsaved: boolean;
  onHeard: (id: string) => void;
  onUnheard: (id: string) => void;
  onAdd: (id: string) => void;
  onReject: (id: string) => void;
  /** Takes back the last add or reject */
  onUndo: () => void;
  onClose: () => void;
}

const shuffled = (songs: Song[]) => {
  const next = [...songs];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
};

const HOW_TO_KEY = 'hottest100_explorer_listen_howto';
const seenHowTo = () => { try { return localStorage.getItem(HOW_TO_KEY) === 'seen'; } catch { return false; } };

type Answer = 'skip' | 'add' | 'reject';
const STAMPS: Record<Answer | 'back', string> = { skip: 'Later', add: 'Added', reject: 'Rejected', back: 'Back' };
/** Taps on the cover this soon after an answer are left over from the last song (a double tap) */
const TAP_GAP_MS = 350;

/**
 * Plays the clips one after another. Swipe forward (left) to reject a song, tap its cover to add it, or skip
 * it for now, which sends it to the back of the queue, so it only ends once every song is added or rejected.
 * Swipe back (right) to undo the last answer. A clip left to finish counts as a skip.
 */
export const ExplorerListen: React.FC<Props> = ({ songs, newCount, only, unsaved, onHeard, onUnheard, onAdd, onReject, onUndo, onClose }) => {
  /** Skipped songs still come after the new ones */
  const mixUp = (list: Song[], later = new Set(songs.slice(newCount).map((s) => s.id))) => {
    return [...shuffled(list.filter((s) => !later.has(s.id))), ...shuffled(list.filter((s) => later.has(s.id)))];
  };
  const [queue, setQueue] = useState(() => mixUp(songs));
  const [mixed, setMixed] = useState(true);
  /** What happened to each song already gone past */
  const [answers, setAnswers] = useState<Answer[]>([]);
  /** The song that was just answered (or swiped back from), on its way off the screen */
  const [leaving, setLeaving] = useState<{ song: Song; how: Answer | 'back'; from: number; key: number } | null>(null);
  /** The song on show came back, so it slides in from where it went */
  const [returned, setReturned] = useState(false);
  const answeredAt = useRef(0);
  const [autoPlay, setAutoPlay] = useAutoPlay();
  /** Shown the first time on each device, and from the button at the bottom */
  const [howTo, setHowTo] = useState(() => songs.length > 0 && !seenHowTo());
  const at = answers.length;
  const song: Song | undefined = queue[at];
  const added = answers.filter((a) => a === 'add').length;
  const rejected = answers.filter((a) => a === 'reject').length;
  const onSkipped = !!song && queue.slice(0, at).includes(song);
  /** Clips in a row that finished with nobody answering */
  const unanswered = useRef(0);

  const answer = (what: Answer, from = 0) => {
    if (!song) return;
    onHeard(song.id);
    if (what === 'add') onAdd(song.id);
    if (what === 'reject') onReject(song.id);
    if (what === 'skip') setQueue([...queue, song]);
    unanswered.current = 0;
    answeredAt.current = Date.now();
    setLeaving({ song, how: what, from, key: answeredAt.current });
    setReturned(false);
    setAnswers([...answers, what]);
  };
  const tapCover = () => { if (Date.now() - answeredAt.current > TAP_GAP_MS) answer('add'); };
  const back = (from = 0) => {
    if (at === 0) return;
    unanswered.current = 0;
    if (answers[at - 1] !== 'skip') onUndo();
    else {
      // It isn't at the back of the queue any more
      const again = queue.lastIndexOf(queue[at - 1]);
      setQueue(queue.filter((_, i) => i !== again));
    }
    answeredAt.current = Date.now();
    setLeaving(song ? { song, how: 'back', from, key: answeredAt.current } : null);
    setReturned(true);
    onUnheard(queue[at - 1].id);
    setAnswers(answers.slice(0, -1));
  };
  const swipe = useSwipeAway({ onLeft: (from) => answer('reject', from), onRight: at > 0 ? back : undefined });
  /** The phone took the swipe, so do what it was meant for */
  const edgeSwipe = (side: 'left' | 'right') => {
    if (side === 'right' ? !song : at === 0) return false;
    if (side === 'right') answer('reject'); else back();
    return true;
  };
  const closeHowTo = () => {
    setHowTo(false);
    try { localStorage.setItem(HOW_TO_KEY, 'seen'); } catch { /* private browsing */ }
  };
  const mix = () => {
    // Only what's still to come moves; turning it off goes back to the page's order
    const rest = queue.slice(at);
    // Skipped in an earlier visit or this one, so they stay after the new songs
    const later = new Set([...songs.slice(newCount), ...queue.filter((_, i) => answers[i] === 'skip')].map((s) => s.id));
    const inOrder = new Map(songs.map((s, i) => [s.id, i + (later.has(s.id) ? songs.length : 0)]));
    setQueue([...queue.slice(0, at), ...(mixed ? rest.sort((a, b) => inOrder.get(a.id)! - inOrder.get(b.id)!) : mixUp(rest, later))]);
    setMixed(!mixed);
  };

  const url = song?.previewUrl;
  useEffect(() => {
    if (url && autoPlay && !howTo) playPreview(url); else stopPreview();
  }, [url, at, autoPlay, howTo]);
  useEffect(() => onPreviewEnded((ended) => {
    // Once everything left has played with nobody answering, stop, or it would go round all night
    if (!autoPlay || ended !== url || unanswered.current >= queue.length - at) return;
    const run = unanswered.current + 1;
    answer('skip');
    unanswered.current = run;
  }));

  return (
    <ExplorerStage
      title="Listen through"
      status={song ? `${(queue.length - at).toLocaleString()} to go${only ? ` · ${only}` : ''}${added ? ` · ${added} added` : ''}${onSkipped ? ' · Skipped earlier' : ''}` : undefined}
      autoPlay={[autoPlay, setAutoPlay]}
      unsaved={unsaved}
      keys={howTo ? undefined : { ArrowLeft: () => answer('reject'), ArrowDown: () => answer('skip'), ArrowRight: () => answer('add'), Backspace: () => back() }}
      onEdgeSwipe={howTo ? undefined : edgeSwipe}
      cover={howTo && <ExplorerHowTo started={at > 0} onStart={closeHowTo} />}
      backdrop={song?.thumbnail && <div className="explorer-listen-back" aria-hidden="true"><img key={song.id} src={song.thumbnail} alt="" /></div>}
      onClose={onClose}
    >
      {song ? (
        <>
          <div className="explorer-stage-main">
            <div className="explorer-swipe" {...swipe}>
              <div key={at} className={`explorer-swipe-card${returned ? ' is-returned' : ''}`}>
                <StageArt song={song} onAdd={tapCover} />
                <StageSongText song={song} />
                <span className="explorer-stamp is-reject" aria-hidden="true">{STAMPS.reject}</span>
                <span className="explorer-stamp is-back" aria-hidden="true">{STAMPS.back}</span>
              </div>
              {[queue[at - 1], queue[at + 1]].map((s, i) => s?.thumbnail && <img key={at + i * 2} className={`explorer-swipe-behind ${i ? 'is-next' : 'is-last'}`} src={s.thumbnail} alt="" />)}
              {leaving && (
                <div
                  key={leaving.key}
                  className={`explorer-swipe-gone is-${leaving.how}`}
                  style={{ '--from': `${leaving.from}px` } as React.CSSProperties}
                  aria-hidden="true"
                  onAnimationEnd={() => setLeaving(null)}
                >
                  <div className="explorer-art">
                    {leaving.song.thumbnail ? <img src={leaving.song.thumbnail} alt="" /> : <span className="explorer-art-blank"><Icon name="music" /></span>}
                  </div>
                  <span className={`explorer-stamp is-${leaving.how}`}>{STAMPS[leaving.how]}</span>
                </div>
              )}
            </div>
            <p className="explorer-swipe-hint"><span className="is-touch">Swipe left to reject, right to go back. Tap the cover to add.</span><span className="is-keys">Arrow keys: left to reject, down to skip, right to add.</span></p>
          </div>
          <div className="explorer-stage-actions is-three">
            <button type="button" className="explorer-answer is-reject" aria-label={`Reject ${song.title}`} title="Reject" onClick={() => answer('reject')}><Icon name="close" /></button>
            <button type="button" className="explorer-answer is-no" onClick={() => answer('skip')}>Skip for now</button>
            <button type="button" className="explorer-answer is-yes" aria-label={`Add ${song.title}`} title="Add" onClick={() => answer('add')}><Icon name="plus" /></button>
          </div>
          <div className="explorer-stage-foot">
            <button type="button" className="explorer-secondary is-small" disabled={at === 0} onClick={() => back()}><Icon name="undo" /> Back</button>
            <button type="button" className="explorer-secondary is-small" onClick={mix}>{mixed ? 'Play in order' : 'Shuffle'}</button>
            <button type="button" className="explorer-secondary is-small" aria-label="How it works" title="How it works" onClick={() => setHowTo(true)}><Icon name="info" /></button>
          </div>
        </>
      ) : (
        <div className="explorer-stage-main is-finished">
          <p className="explorer-stage-big">{queue.length ? 'That\'s all of them' : 'Nothing left to hear'}</p>
          <p>
            {queue.length
              ? `You added ${added} and rejected ${rejected}.`
              : only ? `You've added or rejected every ${only} song with a clip. Clear the filters to hear more.` : 'You\'ve added or rejected every song with a clip.'}
          </p>
          <button type="button" className="explorer-cta" onClick={onClose}>Done</button>
          {at > 0 && <button type="button" className="explorer-link" onClick={() => back()}>Back to the last song</button>}
        </div>
      )}
    </ExplorerStage>
  );
};
