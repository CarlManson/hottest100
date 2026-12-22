import React, { useEffect, useState } from 'react';
import { useAutoPlay } from '../hooks/useAutoPlay';
import type { Song } from '../types';
import { TEN } from '../utils/explorerList';
import { playPreview, stopPreview } from '../utils/previewPlayer';
import { ExplorerStage, StageArt, StageSongText } from './ExplorerStage';
import { Icon } from './icons/Icon';

interface Props {
  /** The list, best first, as it is now */
  ids: string[];
  songById: Map<string, Song>;
  onCut: (id: string) => void;
  onUndoCut: () => void;
  onClose: () => void;
}

/** Goes through the list from the bottom up, one song at a time: keep it or cut it */
export const ExplorerCull: React.FC<Props> = ({ ids, songById, onCut, onUndoCut, onClose }) => {
  const [queue, setQueue] = useState(() => [...ids].reverse());
  const [answers, setAnswers] = useState<('keep' | 'cut')[]>([]);
  // Stops once at ten, then carries on if they want to keep going
  const [pastTen, setPastTen] = useState(ids.length <= TEN);
  const [autoPlay, setAutoPlay] = useAutoPlay();
  const at = answers.length;
  const downToTen = ids.length <= TEN && !pastTen;
  const song = downToTen ? undefined : songById.get(queue[at]);
  const cut = answers.filter((a) => a === 'cut').length;

  const answer = (what: 'keep' | 'cut') => {
    if (!song) return;
    if (what === 'cut') onCut(song.id);
    setAnswers([...answers, what]);
  };
  const back = () => {
    if (at === 0) return;
    if (answers[at - 1] === 'cut') onUndoCut();
    setAnswers(answers.slice(0, -1));
  };

  const url = song?.previewUrl;
  useEffect(() => {
    if (url && autoPlay) playPreview(url); else stopPreview();
  }, [url, autoPlay]);

  const over = ids.length - TEN;
  return (
    <ExplorerStage
      title="Cull round"
      status={song ? `${ids.length} in your list${over > 0 ? ` · ${over} over ten` : ''}` : undefined}
      autoPlay={[autoPlay, setAutoPlay]}
      keys={{ ArrowLeft: () => answer('cut'), ArrowRight: () => answer('keep'), Backspace: back }}
      onClose={onClose}
    >
      {song ? (
        <>
          <div className="explorer-stage-main">
            <StageArt key={song.id} song={song} />
            <StageSongText song={song} />
            <p className={`explorer-stage-rank${ids.indexOf(song.id) < TEN ? ' is-in' : ''}`}>
              Number {ids.indexOf(song.id) + 1}{ids.indexOf(song.id) < TEN && ', in your ten'}
            </p>
          </div>
          <div className="explorer-stage-actions">
            <button type="button" className="explorer-answer is-no" onClick={() => answer('cut')}><Icon name="close" /> Cut</button>
            <button type="button" className="explorer-answer is-yes" onClick={() => answer('keep')}><Icon name="check" /> Keep</button>
          </div>
          <div className="explorer-stage-foot">
            <button type="button" className="explorer-secondary is-small" disabled={at === 0} onClick={back}><Icon name="undo" /> Back</button>
            <span>{at + 1} of {queue.length}</span>
          </div>
        </>
      ) : (
        <div className="explorer-stage-main is-finished">
          <p className="explorer-stage-big">{downToTen ? 'You\'re down to ten' : `${ids.length} left`}</p>
          <p>
            {cut === 0 ? 'You kept every song.' : `You cut ${cut} ${cut === 1 ? 'song' : 'songs'}. They're at the bottom of My list if you change your mind.`}
          </p>
          <button type="button" className="explorer-cta" onClick={onClose}>Back to my list</button>
          {downToTen
            ? at < queue.length && <button type="button" className="explorer-link" onClick={() => setPastTen(true)}>Keep going through the rest</button>
            : ids.length > TEN && <button type="button" className="explorer-link" onClick={() => { setQueue([...ids].reverse()); setAnswers([]); }}>Go round again</button>}
          {at > 0 && <button type="button" className="explorer-link" onClick={back}>Back to the last song</button>}
        </div>
      )}
    </ExplorerStage>
  );
};
