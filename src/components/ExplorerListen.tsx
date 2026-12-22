import React, { useEffect, useState } from 'react';
import { useAutoPlay } from '../hooks/useAutoPlay';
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
  onUndoAdd: () => void;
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

/** Plays the clips one after another: skip it, or add it to the list. A clip left to finish counts as a skip. */
export const ExplorerListen: React.FC<Props> = ({ songs, only, unsaved, onHeard, onUnheard, onAdd, onUndoAdd, onClose }) => {
  const [queue, setQueue] = useState(songs);
  const [mixed, setMixed] = useState(false);
  /** What happened to each song already gone past */
  const [answers, setAnswers] = useState<('skip' | 'add')[]>([]);
  const [autoPlay, setAutoPlay] = useAutoPlay();
  const at = answers.length;
  const song: Song | undefined = queue[at];
  const added = answers.filter((a) => a === 'add').length;

  const answer = (what: 'skip' | 'add') => {
    if (!song) return;
    onHeard(song.id);
    if (what === 'add') onAdd(song.id);
    setAnswers([...answers, what]);
  };
  const back = () => {
    if (at === 0) return;
    if (answers[at - 1] === 'add') onUndoAdd();
    onUnheard(queue[at - 1].id);
    setAnswers(answers.slice(0, -1));
  };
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
      keys={{ ArrowLeft: () => answer('skip'), ArrowRight: () => answer('add'), Backspace: back }}
      onClose={onClose}
    >
      {song ? (
        <>
          <div className="explorer-stage-main">
            <StageArt key={song.id} song={song} />
            <StageSongText song={song} />
          </div>
          <div className="explorer-stage-actions">
            <button type="button" className="explorer-answer is-no" onClick={() => answer('skip')}><Icon name="arrow-right" /> Skip</button>
            <button type="button" className="explorer-answer is-yes" onClick={() => answer('add')}><Icon name="plus" /> Add</button>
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
              ? `You added ${added} ${added === 1 ? 'song' : 'songs'} this time.`
              : only ? `You've heard or saved every ${only} song with a clip. Clear the filters to hear more.` : 'You\'ve heard or saved every song with a clip.'}
          </p>
          <button type="button" className="explorer-cta" onClick={onClose}>Done</button>
          {at > 0 && <button type="button" className="explorer-link" onClick={back}>Back to the last song</button>}
        </div>
      )}
    </ExplorerStage>
  );
};
