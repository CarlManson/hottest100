import React, { useEffect, useMemo, useState } from 'react';
import type { ExplorerProgress } from '../hooks/useExplorerProgress';
import { useAutoPlay } from '../hooks/useAutoPlay';
import type { Song } from '../types';
import { sameIds, TEN } from '../utils/explorerList';
import { countingDuels, faceOffLevel, LEVELS_TO_ENCORE, losingRun, nextPair, pickOutcome, picksNeeded, rankByDuels, type Duel, type PickOutcome } from '../utils/faceOff';
import { type FaceOffRules, type KeptOut, ruleBook, rulesOn, savedRules, saveRules } from '../utils/faceOffRules';
import { keepPlaces, onPreviewEnded, playPreview, stopPreview, togglePreview, usePreviewPlaying, usePreviewProgress } from '../utils/previewPlayer';
import { ExplorerRules } from './ExplorerRules';
import { ExplorerSheet } from './ExplorerSheet';
import { ExplorerStage } from './ExplorerStage';
import { SongArtwork } from './SongArtwork';
import { SongLink } from './SongLink';
import { SongSpotify } from './SongSpotify';
import { Icon } from './icons/Icon';
import { VsBadge } from './VsBadge';

interface Props {
  /** My list. Its order only changes when they stop or look at it, never part way through a run of picks */
  ids: string[];
  /** Songs held at their number, which sit out */
  held: ReadonlySet<string>;
  songById: Map<string, Song>;
  progress: ExplorerProgress;
  onReorder: (ids: string[]) => void;
  /** Takes a song that keeps losing out of My list */
  onTakeOut: (id: string) => void;
  /** Puts it back at the number it was at */
  onPutBack: (id: string, rank: number) => void;
  /** Whether there are picks the list's order doesn't show yet, so they aren't lost if the page is closed */
  onWaiting: (waiting: boolean) => void;
  onClose: () => void;
}

/** How long the result of a pick stays up before the next pair, longer when there's something to shout about */
const REVEAL_MS = 650;
const CALLOUT_MS = 1100;

const KEPT_OUT: Record<KeptOut, string> = { artist: 'Same artist', aussie: 'Aussies first', cover: 'Like A Version' };

interface Reveal {
  left: Song;
  right: Song;
  /** Null for a draw */
  winner: string | null;
  outcome: PickOutcome;
  /** The loser keeps losing: how many in a row. Once the result has played out, ask whether to take it out */
  losses: number | null;
  asking?: boolean;
}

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
      <div className="explorer-fighter-name">
        <p className="explorer-fighter-title">{song.title}</p>
        <p className="explorer-fighter-artist">{song.artist}</p>
      </div>
    </div>
  );
};

/** Face-off: two songs at a time, pick the one you like more, for as long as you like (src/utils/faceOff.ts) */
export const ExplorerFaceOff: React.FC<Props> = ({ ids, held, songById, progress, onReorder, onTakeOut, onPutBack, onWaiting, onClose }) => {
  const { duels, addDuel, removeDuel, forgetDuels, unsaved } = progress;
  const [autoPlay, setAutoPlay] = useAutoPlay();
  /** Picks since the list was last put in order */
  const [recent, setRecent] = useState<string[]>([]);
  /** Songs taken out since then, by the pick that did it, so Back can return them */
  const [takenOut, setTakenOut] = useState<Record<string, { id: string; rank: number }>>({});
  const [result, setResult] = useState<{ before: string[]; after: string[]  } | null>(null);
  const [wentBack, setWentBack] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [rules, setRulesState] = useState(savedRules);
  const [ruling, setRuling] = useState(false);
  /** The rules have changed since the list was last put in order, so it needs it even without a new pick */
  const [rulesMoved, setRulesMoved] = useState(false);
  const book = useMemo(() => ruleBook(rules, songById), [rules, songById]);
  const pair = useMemo(() => nextPair(ids, duels, held, book), [ids, duels, held, book]);
  const open = useMemo(() => ids.filter((id) => !held.has(id)), [ids, held]);
  const done = useMemo(() => countingDuels(open, duels).length, [open, duels]);
  const needed = picksNeeded(open);
  const ready = done >= needed;
  const level = faceOffLevel(done, needed);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  // The pick is saved straight away; the pair it was made on stays up while the result plays out
  const left = result ? undefined : reveal?.left ?? (pair ? songById.get(pair[0]) : undefined);
  const right = result ? undefined : reveal?.right ?? (pair ? songById.get(pair[1]) : undefined);
  useEffect(() => {
    if (!reveal || reveal.asking) return;
    const timer = window.setTimeout(() => setReveal(reveal.losses ? { ...reveal, asking: true } : null), reveal.outcome.callout ? CALLOUT_MS : REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [reveal]);

  const answer = (winner?: Song, loser?: Song, draw = false) => {
    if (!winner || !loser || !left || !right || reveal) return;
    const duel: Duel = { id: crypto.randomUUID(), winner: winner.id, loser: loser.id, draw, counts: true };
    addDuel(duel);
    setRecent([...recent, duel.id]);
    onWaiting(true);
    const all = [...duels, duel];
    setReveal({ left, right, winner: draw ? null : winner.id, outcome: pickOutcome(ids, all, held, book), losses: losingRun(ids, all, held, book) });
    navigator.vibrate?.(draw ? 10 : 20);
  };
  const back = () => {
    const last = recent.at(-1);
    if (!last || reveal) return;
    removeDuel(last);
    if (takenOut[last]) onPutBack(takenOut[last].id, takenOut[last].rank);
    setRecent(recent.slice(0, -1));
    if (recent.length === 1 && !rulesMoved) onWaiting(false);
  };

  const loser = reveal?.asking ? (reveal.winner === reveal.left.id ? reveal.right : reveal.left) : undefined;
  const takeOut = () => {
    const pick = recent.at(-1);
    if (!loser || !pick) return;
    setTakenOut({ ...takenOut, [pick]: { id: loser.id, rank: ids.indexOf(loser.id) + 1 } });
    onTakeOut(loser.id);
    setReveal(null);
  };

  /** Puts My list in the order the picks and rules point to. Nothing moves without a new pick or a change of rules. */
  const reorder = () => {
    const after = recent.length > 0 || rulesMoved ? rankByDuels(ids, duels, held, book) : ids;
    if (!sameIds(after, ids)) onReorder(after);
    onWaiting(false);
    setRecent([]);
    setRulesMoved(false);
    return after;
  };
  const setRules = (next: FaceOffRules) => {
    setRulesState(next);
    saveRules(next);
    if (!result) {
      setRulesMoved(true);
      onWaiting(true);
      return;
    }
    // On My order, show what the new rules do straight away, starting from the order it opened with
    const after = rankByDuels(result.before, duels, held, ruleBook(next, songById));
    if (!sameIds(after, ids)) onReorder(after);
    setResult({ ...result, after });
    setWentBack(false);
  };
  const names = rulesOn(rules);
  const met = useMemo(() => !book || book.met(rankByDuels(ids, duels, held), held), [book, ids, duels, held]);
  const rulesSheet = ruling && (
    <ExplorerRules rules={rules} onChange={setRules} met={met} onClose={() => setRuling(false)} />
  );
  const showOrder = () => {
    stopPreview();
    setReveal(null);
    setWentBack(false);
    setResult({ before: ids, after: reorder() });
  };
  /** Forgets every pick (the rules stay). My list stays in the order it's in, and locked songs stay locked */
  const reset = () => {
    stopPreview();
    forgetDuels();
    onWaiting(false);
    setRecent([]);
    setReveal(null);
    setResult(null);
    setResetting(false);
  };
  const resetSheet = resetting && (
    <ExplorerSheet title="Reset Face-off?" onClose={() => setResetting(false)}>
      <p>This forgets {duels.length === 1 ? 'the pick' : <><strong>all {duels.length.toLocaleString()} picks</strong></>} you've made, so every song starts level again. You can't undo it.</p>
      <p>My list stays in the order it's in now.</p>
      <div className="explorer-sheet-actions">
        <button type="button" className="explorer-secondary" onClick={() => setResetting(false)}>Cancel</button>
        <button type="button" className="explorer-cta is-danger" onClick={reset}>Reset</button>
      </div>
    </ExplorerSheet>
  );
  const loserSheet = loser && (
    <ExplorerSheet title={`${reveal?.losses} losses in a row`} onClose={() => setReveal(null)}>
      <div className="explorer-loser">
        <SongArtwork song={loser} className="w-14 h-14 rounded" />
        <span className="explorer-song-text">
          <span className="explorer-song-title">{loser.title}</span>
          <span className="explorer-song-artist">{loser.artist}</span>
        </span>
      </div>
      <p>Take it out of My list? You'll need fewer picks to get to a good order. If you change your mind, the Back button undoes it.</p>
      <div className="explorer-loser-save"><SongSpotify song={loser} intro={<p>Don't want to forget it? Save it on Spotify first.</p>} /></div>
      <div className="explorer-sheet-actions">
        <button type="button" className="explorer-secondary" onClick={() => setReveal(null)}>Keep it</button>
        <button type="button" className="explorer-cta" onClick={takeOut}>Take it out</button>
      </div>
    </ExplorerSheet>
  );
  const close = () => {
    reorder();
    onClose();
  };

  // The first song's clip, then the second's
  const leftUrl = left?.previewUrl;
  const rightUrl = right?.previewUrl;
  // Going back and forth between the two picks each up where it left off. Before the effect below, so a new pair starts fresh
  useEffect(() => keepPlaces(), [leftUrl, rightUrl]);
  useEffect(() => {
    const first = leftUrl ?? rightUrl;
    if (first && autoPlay) playPreview(first); else stopPreview();
  }, [leftUrl, rightUrl, autoPlay]);
  useEffect(() => onPreviewEnded((url) => { if (autoPlay && url === leftUrl && rightUrl) playPreview(rightUrl); }), [autoPlay, leftUrl, rightUrl]);

  if (result) {
    const was = new Map(result.before.map((id, i) => [id, i + 1]));
    const champion = songById.get((wentBack ? result.before : result.after)[0]);
    const moved = !sameIds(result.before, result.after);
    const keptOut = !wentBack && book ? book.keptOut(rankByDuels(result.before, duels, held), held) : null;
    const goBack = () => {
      // The picks still count, so a slip here doesn't throw a long session away. Starting again forgets them
      onReorder(result.before);
      setWentBack(true);
    };
    return (
      <>
      <ExplorerStage title="Your order" status={wentBack ? 'Your old order is back' : ready ? 'In good shape' : `Still rough: about ${needed - done} more ${needed - done === 1 ? 'pick' : 'picks'} to a good order`} unsaved={unsaved} onClose={onClose}>
        {champion && (
          <div className="explorer-champion">
            <span className="explorer-champion-art">{champion.thumbnail ? <img src={champion.thumbnail} alt="" /> : <Icon name="music" />}</span>
            <div><p><Icon name="crown" /> Your number 1</p><strong>{champion.title}</strong><span>{champion.artist}</span></div>
          </div>
        )}
        <div className="explorer-rules-line">
          <p>{names.length === 0 ? 'No rules on' : wentBack ? 'Your old order, without the rules' : names.join(' · ')}</p>
          <button type="button" className="explorer-secondary is-small" onClick={() => setRuling(true)}><Icon name="sliders" /> Rules</button>
        </div>
        {!wentBack && !met && <p className="explorer-rules-note">Not enough songs in My list for {names.length === 1 ? 'this rule' : 'these rules'}, so the last spots go to the next best.</p>}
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
                    <span className="explorer-song-artist"><span>{song.artist}</span><SongLink song={song} /></span>
                  </span>
                  {held.has(id) && <span className="explorer-held"><Icon name="lock" /> Locked</span>}
                  {keptOut?.has(id) ? <span className="explorer-crossed is-out">{KEPT_OUT[keptOut.get(id)!]}</span> : crossed && <span className={`explorer-crossed is-${crossed}`}>{crossed === 'in' ? 'Into your ten' : 'Out of your ten'}</span>}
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
        {duels.length > 0 && <button type="button" className="explorer-secondary is-small explorer-face-reset" onClick={() => setResetting(true)}>Reset Face-off</button>}
        <div className="explorer-stage-end">
          <button type="button" className="explorer-cta" onClick={() => setResult(null)}>Keep going</button>
          <div>
            {!wentBack && moved && <button type="button" className="explorer-secondary" onClick={goBack}><Icon name="undo" /> Old order</button>}
            <button type="button" className="explorer-secondary" onClick={onClose}>Done for now</button>
          </div>
        </div>
      </ExplorerStage>
      {resetSheet}
      {rulesSheet}
      </>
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
    <>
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
            <VsBadge className="explorer-vs" />
            <Fighter song={right} side="right" {...side(right)} onPick={() => answer(right, left)} />
            {reveal?.outcome.callout && <p className="explorer-callout" role="status">{reveal.outcome.callout}</p>}
          </div>
          <div className="explorer-stage-tip">
            <p>{ready
              ? 'Your order\'s in good shape. Every extra pick sharpens it.'
              : recent.length === 0 ? <><span className="is-touch">Tap</span><span className="is-keys">Click</span> the one you like more. Nothing gets cut unless you say so.</> : 'Stop any time. Your picks are saved.'}<span className="is-keys"> Arrow keys work too: left, right, or down for too close.</span></p>
            <button type="button" className={`explorer-face-reset${names.length ? ' is-on' : ''}`} onClick={() => { stopPreview(); setRuling(true); }}>Rules{names.length > 0 && `: ${names.length} on`}</button>
            {duels.length > 0 && <button type="button" className="explorer-face-reset" onClick={() => { stopPreview(); setResetting(true); }}>Reset</button>}
          </div>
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
    {resetSheet}
    {rulesSheet}
    {loserSheet}
    </>
  );
};
