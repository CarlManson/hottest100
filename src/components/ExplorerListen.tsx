import React, { useEffect, useRef, useState } from 'react';
import { useAutoPlay } from '../hooks/useAutoPlay';
import { useSwipeAway } from '../hooks/useSwipeAway';
import type { Song } from '../types';
import { onPreviewEnded, playPreview, stopPreview } from '../utils/previewPlayer';
import { ExplorerStage, StageArt, StageSongText } from './ExplorerStage';
import { Icon } from './icons/Icon';

interface Props {
  /** Songs to go through, in the order they're shown on the page. Taken once, when this opens */
  songs: Song[];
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

type Answer = 'skip' | 'add' | 'reject';
const STAMPS: Record<Answer, string> = { skip: 'Later', add: 'Added', reject: 'Rejected' };
/** Taps on the cover this soon after an answer are left over from the last song (a double tap) */
const TAP_GAP_MS = 350;

/**
 * Plays the clips one after another. Swipe forward (left) to reject a song, tap its cover to add it, or skip
 * it for now, which brings it back later. A clip left to finish counts as a skip.
 */
export const ExplorerListen: React.FC<Props> = ({ songs, only, unsaved, onHeard, onUnheard, onAdd, onReject, onUndo, onClose }) => {
  const [queue, setQueue] = useState(songs);
  const [mixed, setMixed] = useState(false);
  /** What happened to each song already gone past */
  const [answers, setAnswers] = useState<Answer[]>([]);
  /** The song that was just answered, on its way off the screen */
  const [leaving, setLeaving] = useState<{ song: Song; how: Answer; from: number; key: number } | null>(null);
  const answeredAt = useRef(0);
  const [autoPlay, setAutoPlay] = useAutoPlay();
  const at = answers.length;
  const song: Song | undefined = queue[at];
  const added = answers.filter((a) => a === 'add').length;
  const rejected = answers.filter((a) => a === 'reject').length;
  const skipped = queue.filter((_, i) => answers[i] === 'skip');

  const answer = (what: Answer, from = 0) => {
    if (!song) return;
    onHeard(song.id);
    if (what === 'add') onAdd(song.id);
    if (what === 'reject') onReject(song.id);
    answeredAt.current = Date.now();
    setLeaving({ song, how: what, from, key: answeredAt.current });
    setAnswers([...answers, what]);
  };
  const tapCover = () => { if (Date.now() - answeredAt.current > TAP_GAP_MS) answer('add'); };
  const swipe = useSwipeAway((from) => answer('reject', from));
  const back = () => {
    if (at === 0) return;
    if (answers[at - 1] !== 'skip') onUndo();
    setLeaving(null);
    onUnheard(queue[at - 1].id);
    setAnswers(answers.slice(0, -1));
  };
  const again = () => { setQueue(skipped); setAnswers([]); setMixed(false); setLeaving(null); };
  const mix = () => {
    // Only what's still to come moves; turning it off goes back to the page's order
    const rest = queue.slice(at);
    const inOrder = new Map(songs.map((s, i) => [s.id, i]));
    setQueue([...queue.slice(0, at), ...(mixed ? rest.sort((a, b) => inOrder.get(a.id)! - inOrder.get(b.id)!) : shuffled(rest))]);
    setMixed(!mixed);
  };

  const url = song?.previewUrl;
  useEffect(() => {
    if (url && autoPlay) playPreview(url); else stopPreview();
  }, [url, autoPlay]);
  useEffect(() => onPreviewEnded((ended) => { if (autoPlay && ended === url) answer('skip'); }));

  return (
    <ExplorerStage
      title="Listen through"
      status={song ? `${(queue.length - at).toLocaleString()} to go${only ? ` · ${only}` : ''}${added ? ` · ${added} added` : ''}` : undefined}
      autoPlay={[autoPlay, setAutoPlay]}
      unsaved={unsaved}
      keys={{ ArrowLeft: () => answer('reject'), ArrowDown: () => answer('skip'), ArrowRight: () => answer('add'), Backspace: back }}
      backdrop={song?.thumbnail && <div className="explorer-listen-back" aria-hidden="true"><img key={song.id} src={song.thumbnail} alt="" /></div>}
      onClose={onClose}
    >
      {song ? (
        <>
          <div className="explorer-stage-main">
            <div className="explorer-swipe" {...swipe}>
              <div key={song.id} className="explorer-swipe-card">
                <StageArt song={song} onAdd={tapCover} />
                <StageSongText song={song} />
                <span className="explorer-stamp is-reject" aria-hidden="true">{STAMPS.reject}</span>
              </div>
              {queue[at + 1]?.thumbnail && <img key={queue[at + 1].id} className="explorer-swipe-next" src={queue[at + 1].thumbnail} alt="" />}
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
            <p className="explorer-swipe-hint"><span className="is-touch">Swipe left to reject. Tap the cover to add.</span><span className="is-keys">Arrow keys: left to reject, down to skip, right to add.</span></p>
          </div>
          <div className="explorer-stage-actions is-three">
            <button type="button" className="explorer-answer is-reject" aria-label={`Reject ${song.title}`} title="Reject" onClick={() => answer('reject')}><Icon name="close" /></button>
            <button type="button" className="explorer-answer is-no" onClick={() => answer('skip')}>Skip for now</button>
            <button type="button" className="explorer-answer is-yes" aria-label={`Add ${song.title}`} title="Add" onClick={() => answer('add')}><Icon name="plus" /></button>
          </div>
          <div className="explorer-stage-foot">
            <button type="button" className="explorer-secondary is-small" disabled={at === 0} onClick={back}><Icon name="undo" /> Back</button>
            <button type="button" className="explorer-secondary is-small" aria-pressed={mixed} onClick={mix}>{mixed ? 'Back in order' : 'Shuffle'}</button>
          </div>
        </>
      ) : (
        <div className="explorer-stage-main is-finished">
          <p className="explorer-stage-big">{queue.length ? 'That\'s all of them' : 'Nothing left to hear'}</p>
          <p>
            {queue.length
              ? `You added ${added}, rejected ${rejected} and skipped ${skipped.length}.`
              : only ? `You've added or rejected every ${only} song with a clip. Clear the filters to hear more.` : 'You\'ve added or rejected every song with a clip.'}
          </p>
          {skipped.length > 0 && <button type="button" className="explorer-cta" onClick={again}>Go through the {skipped.length === 1 ? 'one' : skipped.length} you skipped</button>}
          <button type="button" className={skipped.length > 0 ? 'explorer-secondary' : 'explorer-cta'} onClick={onClose}>Done</button>
          {at > 0 && <button type="button" className="explorer-link" onClick={back}>Back to the last song</button>}
        </div>
      )}
    </ExplorerStage>
  );
};
