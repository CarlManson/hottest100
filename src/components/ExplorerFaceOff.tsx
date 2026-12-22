import React, { useEffect, useState } from 'react';
import type { ExplorerProgress } from '../hooks/useExplorerProgress';
import { useAutoPlay } from '../hooks/useAutoPlay';
import type { Song } from '../types';
import { sameIds, TEN } from '../utils/explorerList';
import { applyDuels, faceOffPool, NEAR, roundState, type Duel } from '../utils/faceOff';
import { onPreviewEnded, playPreview, stopPreview } from '../utils/previewPlayer';
import { ExplorerStage, StageArt, StageSongText } from './ExplorerStage';
import { SongArtwork } from './SongArtwork';
import { Icon } from './icons/Icon';

interface Props {
  ids: string[];
  songById: Map<string, Song>;
  progress: ExplorerProgress;
  onReorder: (ids: string[]) => void;
  onClose: () => void;
}

/** Face-off: two songs at a time, pick the one you like more. Nobody is knocked out (src/utils/faceOff.ts) */
export const ExplorerFaceOff: React.FC<Props> = ({ ids, songById, progress, onReorder, onClose }) => {
  const { duels, addDuel, removeDuel, stopCounting, forgetDuels, unsaved } = progress;
  const [autoPlay, setAutoPlay] = useAutoPlay();
  const [near, setNear] = useState<boolean | null>(null);
  /** False until this round has an answer from this visit, so a round with only leftovers isn't carried on */
  const [answered, setAnswered] = useState(false);
  const [result, setResult] = useState<{ round: number; before: string[]; after: string[] } | null>(null);
  const [wentBack, setWentBack] = useState(false);

  const state = near === null || result ? null : roundState(ids, duels, near, !answered);
  const pair = state?.pair;
  const left = pair && songById.get(pair[0]);
  const right = pair && songById.get(pair[1]);
  const last = state && duels.filter((d) => d.near === near && d.round === state.round).at(-1);

  const answer = (winner: Song | null | undefined, loser: Song | null | undefined, draw = false) => {
    if (!winner || !loser || !state || near === null) return;
    const duel: Duel = { id: crypto.randomUUID(), winner: winner.id, loser: loser.id, draw, round: state.round, near, counts: true };
    addDuel(duel);
    setAnswered(true);
    const all = [...duels, duel];
    if (!roundState(ids, all, near).pair) {
      const after = applyDuels(ids, all, near);
      stopPreview();
      setWentBack(false);
      setResult({ round: state.round, before: ids, after });
      onReorder(after);
    }
  };
  const back = () => { if (last) removeDuel(last.id); };

  // The first song's clip, then the second's
  const leftUrl = left?.previewUrl;
  const rightUrl = right?.previewUrl;
  useEffect(() => {
    const first = leftUrl ?? rightUrl;
    if (first && autoPlay) playPreview(first); else stopPreview();
  }, [leftUrl, rightUrl, autoPlay]);
  useEffect(() => onPreviewEnded((url) => { if (autoPlay && url === leftUrl && rightUrl) playPreview(rightUrl); }), [autoPlay, leftUrl, rightUrl]);

  if (near === null) {
    const whole = roundState(ids, duels, false, true);
    const close = roundState(ids, duels, true, true);
    const canGoNear = faceOffPool(ids, true).length >= 4;
    return (
      <ExplorerStage title="Face-off" onClose={onClose}>
        <div className="explorer-stage-main is-finished">
          <p className="explorer-stage-big">Which do you like more?</p>
          <p>Two songs at a time, you pick one. Winners move up and the others move down, but nothing gets cut. The more rounds you play, the truer your order gets.</p>
          <div className="explorer-faceoff-choices">
            <button type="button" className="explorer-choice" onClick={() => setNear(false)}>
              <strong>My whole list</strong>
              <span>{whole.done > 0 ? `Carry on round ${whole.round}: ${whole.done} of ${whole.total} done` : `Round ${whole.round}: ${whole.total} picks`}</span>
            </button>
            {canGoNear && (
              <button type="button" className="explorer-choice" onClick={() => setNear(true)}>
                <strong>Near the line only</strong>
                <span>{close.done > 0 ? `Carry on round ${close.round}: ${close.done} of ${close.total} done` : `Just numbers ${NEAR.from} to ${Math.min(NEAR.to, ids.length)}: ${close.total} picks`}</span>
              </button>
            )}
          </div>
          {ids.length > 60 && <p className="explorer-stage-tip">That's a long list. A Cull round first makes for quicker rounds.</p>}
          {duels.length > 0 && <button type="button" className="explorer-link" onClick={forgetDuels}>Forget my past results and start fresh</button>}
        </div>
      </ExplorerStage>
    );
  }

  if (result) {
    const was = new Map(result.before.map((id, i) => [id, i + 1]));
    const pool = faceOffPool(wentBack ? result.before : result.after, near);
    const first = near ? NEAR.from : 1;
    const moved = !sameIds(result.before, result.after);
    const undoRound = () => {
      onReorder(result.before);
      stopCounting((d) => d.near === near && d.round === result.round);
      setWentBack(true);
    };
    const next = () => { setResult(null); setAnswered(false); };
    return (
      <ExplorerStage title={`Round ${result.round} done`} status={wentBack ? 'Your old order is back' : moved ? 'Here\'s your new order' : 'Your order didn\'t change'} unsaved={unsaved} onClose={onClose}>
        <ol className="explorer-result">
          {pool.map((id, i) => {
            const song = songById.get(id);
            const rank = first + i;
            const from = was.get(id) ?? rank;
            const crossed = from > TEN && rank <= TEN ? 'in' : from <= TEN && rank > TEN ? 'out' : null;
            return song && (
              <React.Fragment key={id}>
                {rank === TEN + 1 && <li className="explorer-line"><span>Your ten are above this line</span></li>}
                <li className={`explorer-ranked${rank <= TEN ? ' is-in' : ''}`}>
                  <span className="explorer-rank">{rank}</span>
                  <SongArtwork song={song} className="w-10 h-10 rounded" />
                  <span className="explorer-song-text">
                    <span className="explorer-song-title">{song.title}</span>
                    <span className="explorer-song-artist">{song.artist}</span>
                  </span>
                  {crossed && <span className={`explorer-crossed is-${crossed}`}>{crossed === 'in' ? 'Into your ten' : 'Out of your ten'}</span>}
                  <span className={`explorer-move ${from > rank ? 'is-up' : from < rank ? 'is-down' : ''}`}>
                    {from === rank ? <span aria-label="Didn't move">–</span> : <><span aria-label={from > rank ? 'Up' : 'Down'}>{from > rank ? '▲' : '▼'}</span>{Math.abs(from - rank)}</>}
                  </span>
                </li>
              </React.Fragment>
            );
          })}
        </ol>
        <div className="explorer-stage-end">
          <button type="button" className="explorer-cta" onClick={next}>Play round {result.round + 1}</button>
          <div>
            {!wentBack && moved && <button type="button" className="explorer-secondary" onClick={undoRound}><Icon name="undo" /> Old order</button>}
            <button type="button" className="explorer-secondary" onClick={onClose}>Done for now</button>
          </div>
        </div>
      </ExplorerStage>
    );
  }

  return (
    <ExplorerStage
      title={near ? 'Near the line' : 'Face-off'}
      status={state && `Round ${state.round} · ${state.done + 1} of ${state.total}`}
      autoPlay={[autoPlay, setAutoPlay]}
      unsaved={unsaved}
      keys={{ ArrowLeft: () => answer(left, right), ArrowRight: () => answer(right, left), ArrowDown: () => answer(left, right, true), Backspace: back }}
      onClose={onClose}
    >
      {left && right ? (
        <>
          <span className="explorer-stage-bar" aria-hidden="true"><span style={{ width: `${(state!.done / state!.total) * 100}%` }} /></span>
          <div className="explorer-versus" key={`${left.id} ${right.id}`}>
            {[[left, right], [right, left]].map(([song, other]) => (
              <div key={song.id} className="explorer-versus-song">
                <StageArt song={song} />
                <StageSongText song={song} />
                <button type="button" className="explorer-answer is-yes" aria-label={`I like ${song.title} more`} onClick={() => answer(song, other)}>This one</button>
              </div>
            ))}
          </div>
          <div className="explorer-stage-foot">
            <button type="button" className="explorer-secondary is-small" disabled={!last} onClick={back}><Icon name="undo" /> Back</button>
            <button type="button" className="explorer-secondary is-small" onClick={() => answer(left, right, true)}>Too close to call</button>
          </div>
        </>
      ) : (
        <div className="explorer-stage-main is-finished"><p>There aren't enough songs in your list for a round.</p></div>
      )}
    </ExplorerStage>
  );
};
