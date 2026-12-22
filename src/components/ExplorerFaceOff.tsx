import React, { useEffect, useMemo, useState } from 'react';
import type { ExplorerProgress } from '../hooks/useExplorerProgress';
import { useAutoPlay } from '../hooks/useAutoPlay';
import type { Song } from '../types';
import { sameIds, TEN } from '../utils/explorerList';
import { countingDuels, faceOffLevel, LEVELS_TO_ENCORE, nextPair, pickOutcome, picksNeeded, rankByDuels, type Duel, type PickOutcome } from '../utils/faceOff';
import { onPreviewEnded, playPreview, stopPreview, togglePreview, usePreviewPlaying, usePreviewProgress } from '../utils/previewPlayer';
import { ExplorerStage } from './ExplorerStage';
import { SongArtwork } from './SongArtwork';
import { Icon } from './icons/Icon';

interface Props {
  /** My list. It only changes when they stop or look at their order, never part way through a run of picks */
  ids: string[];
  songById: Map<string, Song>;
  progress: ExplorerProgress;
  onReorder: (ids: string[]) => void;
  /** Whether there are picks the list's order doesn't show yet, so they aren't lost if the page is closed */
  onWaiting: (waiting: boolean) => void;
  onClose: () => void;
}

/** How long the result of a pick stays up before the next pair, longer when there's something to shout about */
const REVEAL_MS = 650;
const CALLOUT_MS = 1100;

interface Reveal {
  left: Song;
  right: Song;
  /** Null for a draw */
  winner: string | null;
  outcome: PickOutcome;
}

/** A 12-pointed burst, for the VS badge */
const BURST = Array.from({ length: 24 }, (_, i) => {
  const angle = (i * Math.PI) / 12;
  const reach = i % 2 ? 36 : 50;
  return `${(50 + reach * Math.sin(angle)).toFixed(1)},${(50 - reach * Math.cos(angle)).toFixed(1)}`;
}).join(' ');

const Fighter: React.FC<{ song: Song; side: 'left' | 'right'; result?: 'win' | 'lose' | 'draw'; ranks?: [number, number]; onPick: () => void }> = ({ song, side, result, ranks, onPick }) => {
  const playing = usePreviewPlaying(song.previewUrl);
  const progress = usePreviewProgress(song.previewUrl);
  const [broken, setBroken] = useState(false);
  const moved = ranks ? ranks[0] - ranks[1] : 0;
  return (
    <div className={`explorer-fighter is-${side}${result ? ` is-${result}` : ''}${playing ? ' is-playing' : ''}`}>
      <div className="explorer-fighter-card">
        <button type="button" className="explorer-fighter-pick" aria-label={`I like ${song.title} by ${song.artist} more`} disabled={!!result} onClick={onPick}>
          {song.thumbnail && !broken
            ? <img src={song.thumbnail} alt="" onError={() => setBroken(true)} />
            : <span className="explorer-art-blank"><Icon name="music" /></span>}
          {ranks && (
            <span className="explorer-fighter-rank">
              #{ranks[1]}{moved !== 0 && <small>{moved > 0 ? '▲' : '▼'}{Math.abs(moved)}</small>}
            </span>
          )}
        </button>
        {song.previewUrl && (
          <>
            <button type="button" className="explorer-fighter-play" aria-label={`${playing ? 'Pause' : 'Play'} ${song.title}`} onClick={() => togglePreview(song.previewUrl!)}>
              <Icon name={playing ? 'pause' : 'play'} />
            </button>
            <span className="explorer-art-progress" aria-hidden="true"><span style={{ transform: `scaleX(${progress})` }} /></span>
          </>
        )}
      </div>
      <p className="explorer-fighter-title">{song.title}</p>
      <p className="explorer-fighter-artist">{song.artist}</p>
    </div>
  );
};

/** Face-off: two songs at a time, pick the one you like more, for as long as you like (src/utils/faceOff.ts) */
export const ExplorerFaceOff: React.FC<Props> = ({ ids, songById, progress, onReorder, onWaiting, onClose }) => {
  const { duels, addDuel, removeDuel, forgetDuels, unsaved } = progress;
  const [autoPlay, setAutoPlay] = useAutoPlay();
  /** Picks since the list was last put in order */
  const [recent, setRecent] = useState<string[]>([]);
  const [result, setResult] = useState<{ before: string[]; after: string[]  } | null>(null);
  const [wentBack, setWentBack] = useState(false);

  const pair = useMemo(() => nextPair(ids, duels), [ids, duels]);
  const done = useMemo(() => countingDuels(ids, duels).length, [ids, duels]);
  const needed = picksNeeded(ids);
  const ready = done >= needed;
  const level = faceOffLevel(done, needed);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  // The pick is saved straight away; the pair it was made on stays up while the result plays out
  const left = result ? undefined : reveal?.left ?? (pair ? songById.get(pair[0]) : undefined);
  const right = result ? undefined : reveal?.right ?? (pair ? songById.get(pair[1]) : undefined);
  useEffect(() => {
    if (!reveal) return;
    const timer = window.setTimeout(() => setReveal(null), reveal.outcome.callout ? CALLOUT_MS : REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [reveal]);

  const answer = (winner?: Song, loser?: Song, draw = false) => {
    if (!winner || !loser || !left || !right || reveal) return;
    const duel: Duel = { id: crypto.randomUUID(), winner: winner.id, loser: loser.id, draw, counts: true };
    addDuel(duel);
    setRecent([...recent, duel.id]);
    onWaiting(true);
    setReveal({ left, right, winner: draw ? null : winner.id, outcome: pickOutcome(ids, [...duels, duel]) });
    navigator.vibrate?.(draw ? 10 : 20);
  };
  const back = () => {
    const last = recent.at(-1);
    if (!last || reveal) return;
    removeDuel(last);
    setRecent(recent.slice(0, -1));
    if (recent.length === 1) onWaiting(false);
  };

  /** Puts My list in the order the picks point to. Nothing moves without a new pick. */
  const reorder = () => {
    const after = recent.length > 0 ? rankByDuels(ids, duels) : ids;
    if (!sameIds(after, ids)) onReorder(after);
    onWaiting(false);
    setRecent([]);
    return after;
  };
  const showOrder = () => {
    stopPreview();
    setReveal(null);
    setWentBack(false);
    setResult({ before: ids, after: reorder() });
  };
  const close = () => {
    reorder();
    onClose();
  };

  // The first song's clip, then the second's
  const leftUrl = left?.previewUrl;
  const rightUrl = right?.previewUrl;
  useEffect(() => {
    const first = leftUrl ?? rightUrl;
    if (first && autoPlay) playPreview(first); else stopPreview();
  }, [leftUrl, rightUrl, autoPlay]);
  useEffect(() => onPreviewEnded((url) => { if (autoPlay && url === leftUrl && rightUrl) playPreview(rightUrl); }), [autoPlay, leftUrl, rightUrl]);

  if (result) {
    const was = new Map(result.before.map((id, i) => [id, i + 1]));
    const champion = songById.get((wentBack ? result.before : result.after)[0]);
    const moved = !sameIds(result.before, result.after);
    const goBack = () => {
      // The picks still count, so a slip here doesn't throw a long session away. Starting again forgets them
      onReorder(result.before);
      setWentBack(true);
    };
    return (
      <ExplorerStage title="Your order" status={wentBack ? 'Your old order is back' : ready ? 'In good shape' : `Still rough: about ${needed - done} more ${needed - done === 1 ? 'pick' : 'picks'} to a good order`} unsaved={unsaved} onClose={onClose}>
        {champion && (
          <div className="explorer-champion">
            <span className="explorer-champion-art">{champion.thumbnail ? <img src={champion.thumbnail} alt="" /> : <Icon name="music" />}</span>
            <div><p><Icon name="crown" /> Your number 1</p><strong>{champion.title}</strong><span>{champion.artist}</span></div>
          </div>
        )}
        <ol className="explorer-result">
          {(wentBack ? result.before : result.after).map((id, i) => {
            const song = songById.get(id);
            const rank = i + 1;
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
                  {from !== rank && (
                    <span className={`explorer-move ${from > rank ? 'is-up' : 'is-down'}`}>
                      <span role="img" aria-label={from > rank ? 'Up' : 'Down'}>{from > rank ? '▲' : '▼'}</span>{Math.abs(from - rank)}
                    </span>
                  )}
                </li>
              </React.Fragment>
            );
          })}
        </ol>
        <button type="button" className="explorer-link explorer-forget" onClick={() => { forgetDuels(); setResult(null); }}>Forget all my picks and start again</button>
        <div className="explorer-stage-end">
          <button type="button" className="explorer-cta" onClick={() => setResult(null)}>Keep going</button>
          <div>
            {!wentBack && moved && <button type="button" className="explorer-secondary" onClick={goBack}><Icon name="undo" /> Old order</button>}
            <button type="button" className="explorer-secondary" onClick={onClose}>Done for now</button>
          </div>
        </div>
      </ExplorerStage>
    );
  }

  const side = (song: Song) => {
    if (!reveal) return {};
    const { outcome, winner } = reveal;
    const id = song.id;
    // A draw keeps no order, so read each song's own ranks back from whichever one it was saved as
    const ranks = winner ? (id === winner ? outcome.winner : outcome.loser) : id === reveal.left.id ? outcome.winner : outcome.loser;
    return { result: winner ? (id === winner ? 'win' as const : 'lose' as const) : 'draw' as const, ranks };
  };

  return (
    <ExplorerStage
      title="Face-off"
      autoPlay={[autoPlay, setAutoPlay]}
      unsaved={unsaved}
      keys={{ ArrowLeft: () => answer(left, right), ArrowRight: () => answer(right, left), ArrowDown: () => answer(left, right, true), Backspace: back }}
      onClose={close}
      className="is-arena"
      backdrop={left && right && (
        <div className="explorer-arena-back" aria-hidden="true" key={`${left.id} ${right.id}`}>
          <span className="is-left">{left.thumbnail && <img src={left.thumbnail} alt="" />}</span>
          <span className="is-right">{right.thumbnail && <img src={right.thumbnail} alt="" />}</span>
        </div>
      )}
    >
      {left && right ? (
        <>
          <div className="explorer-level">
            <p key={level.name}><strong>{level.name}</strong><span role="status">{ready ? `${done} picks` : `${done} of ${needed} to a good order`}</span></p>
            <span className="explorer-level-bar" aria-hidden="true">
              {Array.from({ length: LEVELS_TO_ENCORE }, (_, i) => (
                <span key={i}><span style={{ transform: `scaleX(${Math.min(1, Math.max(0, (done / needed) * LEVELS_TO_ENCORE - i))})` }} /></span>
              ))}
            </span>
          </div>
          <div className={`explorer-arena${reveal ? ' is-revealing' : ''}`} key={`${left.id} ${right.id}`}>
            <Fighter song={left} side="left" {...side(left)} onPick={() => answer(left, right)} />
            <span className="explorer-vs" aria-hidden="true">
              <svg viewBox="0 0 100 100"><polygon points={BURST} /></svg>
              <span>VS</span>
            </span>
            <Fighter song={right} side="right" {...side(right)} onPick={() => answer(right, left)} />
            {reveal?.outcome.callout && <p className="explorer-callout" role="status">{reveal.outcome.callout}</p>}
          </div>
          <p className="explorer-stage-tip">
            {ready
              ? 'Your order\'s in good shape. Every extra pick sharpens it.'
              : recent.length === 0 ? 'Tap the one you like more. Nothing gets cut.' : 'Stop any time. Your picks are saved.'}
          </p>
          <div className="explorer-stage-foot">
            <button type="button" className="explorer-secondary is-small" disabled={recent.length === 0} onClick={back}><Icon name="undo" /> Back</button>
            <button type="button" className="explorer-secondary is-small" onClick={() => answer(left, right, true)}>Too close</button>
            <button type="button" className="explorer-secondary is-small" onClick={showOrder}>My order</button>
          </div>
        </>
      ) : (
        <div className="explorer-stage-main is-finished"><p>There aren't enough songs in your list to compare.</p></div>
      )}
    </ExplorerStage>
  );
};
