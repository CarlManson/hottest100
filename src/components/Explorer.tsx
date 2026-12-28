import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useCountdown } from '../hooks/useCountdownSettings';
import { useExplorerList } from '../hooks/useExplorerList';
import { useExplorerProgress } from '../hooks/useExplorerProgress';
import { useMyMate } from '../hooks/useMyMate';
import { useSwipeRows } from '../hooks/useSwipeRows';
import type { FamilyMember, Song } from '../types';
import { addSongs, bringIn, type BringInWay, cutSongs, EMPTY_LIST, holdLocks, locksOf, moveSong, removeSong, sameList, TEN, toggleLock, topTen, uncutSongs, voteChanges } from '../utils/explorerList';
import { isWaiting, setWaiting } from '../utils/explorerGuest';
import { MIN_FACE_OFF, rankByDuels } from '../utils/faceOff';
import { ruleBook, savedRules } from '../utils/faceOffRules';
import { onPreviewHeard } from '../utils/previewPlayer';
import { SongArtwork } from './SongArtwork';
import { SongSpotify } from './SongSpotify';
import { SongRowText } from './SongRowText';
import { ExplorerBringIn } from './ExplorerBringIn';
import { ExplorerCopy } from './ExplorerCopy';
import { ExplorerFaceOff } from './ExplorerFaceOff';
import { ExplorerListen } from './ExplorerListen';
import { ExplorerPaste } from './ExplorerPaste';
import { ExplorerRanking } from './ExplorerRanking';
import { ExplorerSheet } from './ExplorerSheet';
import { ExplorerToTop } from './ExplorerToTop';
import { ExplorerVotes } from './ExplorerVotes';
import { Icon } from './icons/Icon';
import { StripCover } from './HomeExplorer';
import { VsBadge } from './VsBadge';

/** A button on Mates & Picks that opens this page on a popup, for one mate */
export interface ExplorerJob { kind: 'send' | 'bring'; mateId: string }

type Sort = 'artist' | 'title' | 'popular';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'artist', label: 'Artist' },
  { value: 'title', label: 'Song' },
  { value: 'popular', label: 'Most picked' },
];
type Filter = 'aussie' | 'lav' | 'unsaved' | 'unheard';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'aussie', label: 'Aussie' },
  { value: 'lav', label: 'Like A Version' },
  { value: 'unsaved', label: 'Not in my list' },
  { value: 'unheard', label: 'Not heard yet' },
];
const HIDE_REJECTED_KEY = 'hottest100_explorer_hide_rejected';
const savedHideRejected = () => { try { return localStorage.getItem(HIDE_REJECTED_KEY) === 'on'; } catch { return false; } };
/** Set once a swipe has worked on this device, so the tip above the songs doesn't come back */
const SWIPED_KEY = 'hottest100_explorer_swiped';
/** The same, for My list */
const SWIPED_MINE_KEY = 'hottest100_explorer_swiped_mine';
const savedSwiped = (key: string) => { try { return localStorage.getItem(key) === 'on'; } catch { return false; } };
/** How long the message about a swiped song stays */
const SWIPED_MS = 6000;
const WIPED_MS = 12000;
const compareText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

const SwipeTip: React.FC<{ byArtist: boolean }> = ({ byArtist }) => (
  <span><span className="is-touch">Swipe</span><span className="is-keys">Drag</span> {byArtist ? 'right to reject a song, left for the artist' : 'a song either way to reject it'}</span>
);

/** The poster title, with a few covers beside it on a computer */
const Masthead: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="explorer-masthead">
    <h2 className="explorer-heading">Song Explorer</h2>
    {children}
    <div className="explorer-masthead-covers" aria-hidden="true">{[0, 3, 5].map((at) => <StripCover key={at} at={at} />)}</div>
  </div>
);

/**
 * Explorer: save any number of songs from the full list, rank them, cut them down, and send the top ten to
 * your votes. The list is private to the login (supabase-add-explorer.sql); visitors' lists stay in their browser.
 */
export const Explorer: React.FC<{
  /** Songs just brought over from before they logged in */
  carried?: number;
  onLoginClick?: () => void;
  job?: ExplorerJob | null;
  /** The job has been picked up, so it isn't done again next time */
  onJobTaken?: () => void;
}> = ({ carried = 0, onLoginClick, job, onJobTaken }) => {
  const { songs, familyMembers, countdownResults, hottest200Results } = useApp();
  const { isStaff, isPlayer, userId, maxMates, picksDueAt, refreshAccess } = useAuth();
  const [myMateId] = useMyMate();
  const countdown = useCountdown();
  const locked = (countdown.isEnabled && countdown.isStarted) || countdownResults.length > 0 || hottest200Results.length > 0;

  // A saved list can hold someone's spot on a limited join link for longer, so show the new deadline
  const isGuest = !userId;
  const limited = isPlayer && maxMates < 10;
  const { list: saved, loadState, saveState, saveError, notice, change: save, undo, canUndo, canLock, retrySave, retryLoad } =
    useExplorerList(limited ? refreshAccess : undefined);

  const progress = useExplorerProgress();
  const { heard, markHeard, stopCounting } = progress;
  const canPlay = progress.available && !locked;

  const [view, setView] = useState<'songs' | 'list'>(job ? 'list' : 'songs');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('artist');
  const [filters, setFilters] = useState<Filter[]>([]);
  const [hideRejected, setHideRejectedState] = useState(savedHideRejected);
  const setHideRejected = (hide: boolean) => {
    setHideRejectedState(hide);
    try { localStorage.setItem(HIDE_REJECTED_KEY, hide ? 'on' : 'off'); } catch { /* private browsing */ }
  };
  const [filtering, setFiltering] = useState(false);
  // Only read when the page opens, so the songs don't jump up straight after the first swipe
  const [knowsSwipe] = useState(() => savedSwiped(SWIPED_KEY));
  const [knowsMySwipe] = useState(() => savedSwiped(SWIPED_MINE_KEY));
  const [pasting, setPasting] = useState(false);
  /** Whose picks the send or bring in popup opens on; '' is their own mate */
  const [voting, setVoting] = useState<string | null>(job?.kind === 'send' ? job.mateId : null);
  const [bringing, setBringing] = useState<string | null>(job?.kind === 'bring' ? job.mateId : null);
  useEffect(() => { if (job) onJobTaken?.(); }, [job, onJobTaken]);
  const [facingOff, setFacingOff] = useState(false);
  const [listening, setListening] = useState<{ songs: Song[]; newCount: number } | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  /** The row that's open under All songs */
  const [openId, setOpenId] = useState<string | null>(null);
  const panelsRef = useRef<HTMLDivElement>(null);

  const songById = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  // Songs can leave the catalogue (an added song nobody uses is removed), so only show ones that are still there
  const list = useMemo(() => ({
    songs: saved.songs.filter((id) => songById.has(id)),
    cut: saved.cut.filter((id) => songById.has(id)),
    locked: locksOf(saved).filter((id) => songById.has(id)),
  }), [saved, songById]);
  const held = useMemo(() => new Set(list.locked), [list.locked]);
  const openCount = list.songs.length - held.size;
  const inList = useMemo(() => new Map(list.songs.map((id, i) => [id, i + 1])), [list.songs]);
  const rejected = useMemo(() => new Set(list.cut), [list.cut]);
  const ten = topTen(list);
  const rankedSongs = list.songs.flatMap((id) => songById.get(id) ?? []);

  const pickCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of familyMembers) for (const v of m.votes) counts.set(v.songId, (counts.get(v.songId) ?? 0) + 1);
    return counts;
  }, [familyMembers]);

  const ordered = useMemo(() => {
    const byArtist = (a: typeof songs[number], b: typeof songs[number]) => compareText(a.artist, b.artist) || compareText(a.title, b.title);
    return [...songs].sort(
      sort === 'title' ? (a, b) => compareText(a.title, b.title) || compareText(a.artist, b.artist)
        : sort === 'popular' ? (a, b) => (pickCounts.get(b.id) ?? 0) - (pickCounts.get(a.id) ?? 0) || byArtist(a, b)
        : byArtist);
  }, [songs, sort, pickCounts]);
  const term = search.trim().toLowerCase();
  const shown = ordered.filter((s) =>
    (!term || s.title.toLowerCase().includes(term) || s.artist.toLowerCase().includes(term)) &&
    (!filters.includes('aussie') || s.isAustralian) &&
    (!filters.includes('lav') || /like a version/i.test(s.title)) &&
    (!filters.includes('unsaved') || !inList.has(s.id)) &&
    (!filters.includes('unheard') || !heard.has(s.id)) &&
    (!hideRejected || !rejected.has(s.id)));

  // Edits work on what's shown, so ranks match what the person sees
  const known = useCallback((l: typeof saved) => ({ songs: l.songs.filter((id) => songById.has(id)), cut: l.cut.filter((id) => songById.has(id)), locked: locksOf(l).filter((id) => songById.has(id)) }), [songById]);
  // Every edit goes through here, so nothing can shift a locked song
  const change = useCallback((edit: (l: typeof saved) => typeof saved) => save((l) => { const before = known(l); return holdLocks(before, edit(before)); }), [save, known]);
  const onMove = useCallback((id: string, rank: number) => {
    change((l) => moveSong(l, id, rank));
    // Moving a song by hand beats its old face-off results: it starts again from its new spot
    stopCounting((d) => d.winner === id || d.loser === id);
  }, [change, stopCounting]);
  const onRemove = useCallback((id: string) => change((l) => removeSong(l, id)), [change]);

  /** What the last swipe under All songs did, or that it couldn't because the song is in the list */
  const [swiped, setSwiped] = useState<{ song: Song; ids: string[]; did: 'reject' | 'restore' | 'nothing' } | null>(null);
  const [resetting, setResetting] = useState(false);
  /** The list as it was before a reset, while the message offers to put it back */
  const [wiped, setWiped] = useState<typeof saved | null>(null);
  useEffect(() => {
    if (!wiped) return;
    const timer = window.setTimeout(() => setWiped(null), WIPED_MS);
    return () => window.clearTimeout(timer);
  }, [wiped]);
  const reset = () => {
    setWiped(list);
    setSwiped(null);
    change(() => EMPTY_LIST);
    setResetting(false);
  };
  /** What was just done to My list (picks brought in, or a song swiped). The message goes as soon as the list changes again, so Undo is always about this */
  const [done, setDone] = useState<{ text: React.ReactNode; after: typeof saved } | null>(null);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(null), WIPED_MS);
    return () => window.clearTimeout(timer);
  }, [done]);
  const changeAndSay = (edit: (l: typeof saved) => typeof saved, text: React.ReactNode) => {
    setSwiped(null);
    setWiped(null);
    setDone({ text, after: holdLocks(list, edit(list)) });
    change(edit);
  };
  const onLock = useCallback((id: string) => change((l) => toggleLock(l, id)), [change]);
  const swipeMine = useSwipeRows((id, side) => {
    const song = songById.get(id);
    if (!song || locked) return;
    try { localStorage.setItem(SWIPED_MINE_KEY, 'on'); } catch { /* private browsing */ }
    const rank = inList.get(id);
    if (side === 'left') changeAndSay((l) => removeSong(l, id), <><strong>{song.title}</strong> is out of your list</>);
    else changeAndSay((l) => toggleLock(l, id), held.has(id)
      ? <><strong>{song.title}</strong> is unlocked</>
      : <><strong>{song.title}</strong> is locked at number {rank}. It sits out Face-off.</>);
  });
  const onBringIn = (mate: FamilyMember, ids: string[], way: BringInWay) => {
    changeAndSay((l) => bringIn(l, ids, way), <><strong>{mate.name}'s picks are in My list.</strong> {mate.name}'s own picks haven't changed.</>);
    // Their new places are on purpose, like a move by hand, so old face-off results don't pull them back
    if (way !== 'bottom') stopCounting((d) => ids.includes(d.winner) || ids.includes(d.loser));
    setBringing(null);
    showView('list');
  };
  useEffect(() => {
    if (!swiped) return;
    const timer = window.setTimeout(() => setSwiped(null), SWIPED_MS);
    return () => window.clearTimeout(timer);
  }, [swiped]);
  const songsByArtist = useMemo(() => {
    const groups = new Map<string, Song[]>();
    for (const s of songs) groups.set(s.artist, [...(groups.get(s.artist) ?? []), s]);
    return groups;
  }, [songs]);
  /**
   * What swiping a song left takes with it when they're sorted by artist: the artist's other songs in the same
   * state, so never ones in the list
   */
  const artistSwipe = (song: Song) => (sort !== 'artist' ? [song.id] : songsByArtist.get(song.artist)!
    .filter((s) => s.id === song.id || (!inList.has(s.id) && rejected.has(s.id) === rejected.has(song.id))).map((s) => s.id));
  /** Rejects these songs, or brings them back if `song` is already rejected */
  const rejectOrRestore = (song: Song, ids: string[]) => {
    const did = rejected.has(song.id) ? 'restore' : 'reject';
    setWiped(null);
    setSwiped({ song, ids, did });
    change((l) => (did === 'restore' ? uncutSongs : cutSongs)(l, ids));
  };
  const swipeRows = useSwipeRows((id, side) => {
    const song = songById.get(id);
    if (!song || locked) return;
    if (inList.has(id)) { setWiped(null); setSwiped({ song, ids: [], did: 'nothing' }); return; }
    try { localStorage.setItem(SWIPED_KEY, 'on'); } catch { /* private browsing */ }
    rejectOrRestore(song, side === 'left' ? artistSwipe(song) : [id]);
  });
  const undoSwipe = () => {
    if (!swiped) return;
    const { ids, did } = swiped;
    change((l) => (did === 'restore' ? cutSongs : uncutSongs)(l, ids));
    setSwiped(null);
  };

  // Picks from a Face-off that was closed without stopping it first: put the list in their order now
  const { duels } = progress;
  useEffect(() => {
    if (!canPlay || loadState !== 'ready' || facingOff || !isWaiting(userId)) return;
    setWaiting(userId, false);
    change((l) => ({ ...l, songs: rankByDuels(l.songs, duels, new Set(l.locked), ruleBook(savedRules(), songById)) }));
  }, [canPlay, loadState, facingOff, userId, duels, change, known, songById]);

  // Clips played from the list count as heard too. Listen through waits for an answer, so closing it part way
  // through a song brings that song back next time
  const songByClip = useMemo(() => new Map(songs.map((s) => [s.previewUrl, s.id])), [songs]);
  useEffect(() => {
    if (!canPlay || listening) return;
    return onPreviewHeard((url) => {
      const id = songByClip.get(url);
      if (id && !heard.has(id)) markHeard(id);
    });
  }, [canPlay, listening, songByClip, heard, markHeard]);

  const editableMates = familyMembers.filter((m) => isStaff || (!!userId && m.ownerId === userId));
  const me = editableMates.find((m) => m.id === myMateId)
    ?? editableMates.find((m) => m.userId === userId)
    ?? editableMates.find((m) => m.ownerId === userId);
  const myVotes = me ? me.votes.map((v) => v.songId) : [];
  const changes = voteChanges(ten, myVotes);
  const differs = changes.goingIn.length + changes.comingOut.length > 0;

  // What Listen through plays: the songs on show that have a clip and haven't been saved or rejected. Ones already
  // heard were skipped for now, so they come round again after the new ones
  const undecided = shown.filter((s) => s.previewUrl && !inList.has(s.id) && !rejected.has(s.id));
  const unheard = undecided.filter((s) => !heard.has(s.id));
  const toHear = [...unheard, ...undecided.filter((s) => heard.has(s.id))];

  const showView = (next: 'songs' | 'list') => {
    setView(next);
    // Down a long list, the other tab would otherwise open part way down
    if ((panelsRef.current?.getBoundingClientRect().top ?? 0) < 0) panelsRef.current?.scrollIntoView({ block: 'start' });
  };

  if (loadState !== 'ready') {
    return (
      <div className="explorer-page">
        <Masthead>
          {loadState === 'loading'
            ? <p className="explorer-intro" role="status">Getting your list…</p>
            : <p className="explorer-intro" role="alert">Your list didn't load. <button type="button" className="explorer-link" onClick={() => void retryLoad()}>Try again</button></p>}
        </Masthead>
      </div>
    );
  }

  // The two songs either side of the line, where it's hardest to choose
  const open = rankedSongs.filter((s) => !held.has(s.id));
  const openInTen = open.filter((s) => inList.get(s.id)! <= TEN).length;
  const lineAt = Math.min(Math.max(openInTen - 1, 0), Math.max(open.length - 2, 0));
  const contenders = open.slice(lineAt, lineAt + 2);
  const canBringIn = !locked && !isGuest && editableMates.some((m) => m.votes.length > 0);
  const bringInButton = (look: string) => canBringIn && (
    <button type="button" className={look} onClick={() => setBringing('')}>Bring in {editableMates.length > 1 ? "a mate's" : `${editableMates[0].name}'s`} picks</button>
  );
  const sendVotes = !locked && !isGuest ? (
    <div className="explorer-send">
      <button type="button" className="explorer-cta" onClick={() => setVoting('')}>
        {editableMates.length > 1
          ? `Send ${ten.length === 1 ? 'this' : ten.length < TEN ? `these ${ten.length}` : 'my ten'} to a mate's picks`
          : `Make ${ten.length === 1 ? 'this my vote' : ten.length < TEN ? `these ${ten.length} my votes` : 'these my votes'}`}
      </button>
      {myVotes.length > 0 && (
        <p className="explorer-send-state">
          {differs
            ? `Different from ${me?.name}'s votes: ${changes.goingIn.length} to go in, ${changes.comingOut.length} to come out.`
            : <><Icon name="check" /> {me?.name}'s votes match these.</>}
        </p>
      )}
      {bringInButton('explorer-link')}
    </div>
  ) : null;

  const moving = movingId ? songById.get(movingId) : undefined;
  const movingRank = movingId ? inList.get(movingId) : undefined;
  const moveTo = (rank: number) => { if (movingId) onMove(movingId, rank); setMovingId(null); };

  return (
    <div className="explorer-page">
      <Masthead>
        <p className="explorer-intro">
          {locked
            ? 'The countdown has started, so your list is locked. You can still look through it.'
            : isGuest
              ? 'Save every song you like, put them in order, then get down to your top ten. Your list stays in this browser, and nobody else can see it.'
              : 'Save every song you like, put them in order, then make your top ten your votes. Only you can see this list.'}
        </p>
      </Masthead>
      {carried > 0 && (
        <p className="explorer-notice" role="status">
          The {carried === 1 ? 'song' : `${carried} songs`} you saved before you logged in {carried === 1 ? 'is' : 'are'} in your list. {carried === 1 ? 'It' : 'They'}'ll follow your login to any device now.
        </p>
      )}
      {!locked && limited && picksDueAt && editableMates.reduce((n, m) => n + m.votes.length, 0) < 2 && (
        <p className="explorer-due">
          Spots are limited. Yours is held until {picksDueAt.toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.{' '}
          {list.songs.length >= TEN
            ? 'Make at least 2 songs your votes to keep it for good.'
            : 'Save 10 songs here to hold it for 48 hours after your last change, or vote for at least 2 to keep it for good.'}
        </p>
      )}
      {notice && <p className="explorer-notice" role="alert">{notice}</p>}

      <div className="explorer-tabs" role="group" aria-label="Show">
        <button type="button" className={`explorer-tab${view === 'songs' ? ' is-active' : ''}`} aria-pressed={view === 'songs'} onClick={() => showView('songs')}>
          <Icon name="music" /> All songs
        </button>
        <button type="button" className={`explorer-tab${view === 'list' ? ' is-active' : ''}`} aria-pressed={view === 'list'} onClick={() => showView('list')}>
          My list <span key={list.songs.length} className="explorer-tab-count">{list.songs.length}</span>
        </button>
      </div>

      <div ref={panelsRef} className="explorer-panels">
        <section className={`explorer-songs${view === 'songs' ? '' : ' is-hidden-phone'}`} aria-label="All songs">
          <div className="explorer-panel-head">
            <h3 className="explorer-panel-title">All songs <span>{shown.length.toLocaleString()}</span></h3>
            {!locked && <button type="button" className="explorer-secondary is-small" onClick={() => setPasting(true)}>Paste a list</button>}
          </div>
          {canPlay && (
            <button type="button" className="explorer-listen" onClick={() => setListening({ songs: toHear, newCount: unheard.length })}>
              <Icon name="play" />
              <span><strong>Listen through</strong><span>{toHear.length === 0 ? 'Nothing left to hear' : heard.size === 0 ? `${toHear.length.toLocaleString()} clips, in random order` : `${toHear.length.toLocaleString()} to go`}</span></span>
            </button>
          )}
          <div className="explorer-find">
            <input
              type="search"
              className="explorer-search"
              placeholder="Search songs"
              aria-label="Search by song or artist"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="button" className="explorer-secondary explorer-filter-button" aria-haspopup="dialog" onClick={() => setFiltering(true)}>
              <Icon name="sliders" /> Filter
            </button>
          </div>
          {filters.length > 0 && (
            <div className="explorer-on" role="group" aria-label="Filters that are on">
              {FILTERS.filter((f) => filters.includes(f.value)).map(({ value, label }) => (
                <button key={value} type="button" aria-label={`Turn off ${label}`} onClick={() => setFilters(filters.filter((f) => f !== value))}>{label} <Icon name="close" /></button>
              ))}
            </div>
          )}
          {!locked && !knowsSwipe && shown.length > 0 && (
            <p className="explorer-swipe-tip"><Icon name="swipe-either" /> <SwipeTip byArtist={sort === 'artist'} /></p>
          )}
          <ul className="explorer-song-list" {...(locked ? undefined : swipeRows)}>
            {shown.map((song) => {
              const rank = inList.get(song.id);
              const isRejected = rejected.has(song.id);
              const together = locked || rank ? 1 : artistSwipe(song).length;
              return (
                <li key={song.id} data-swipe-id={song.id} data-swipe-stuck={rank ? '' : undefined} data-swipe-group={together > 1 ? `${song.artist}${isRejected ? ' (rejected)' : ''}` : undefined} data-swipe-count={together > 1 ? `${together} songs` : undefined} className={`explorer-song${rank ? ' is-saved' : isRejected ? ' is-rejected' : ''}`}>
                  <div className="explorer-song-row song-row">
                    <SongArtwork song={song} className="w-11 h-11 rounded" />
                    <SongRowText song={song} open={openId === song.id} onToggle={() => setOpenId(openId === song.id ? null : song.id)} className="explorer-song-text" titleClassName="explorer-song-title" artistClassName="explorer-song-artist" />
                    {sort === 'popular' && !!pickCounts.get(song.id) && (
                      <span className="song-pick-count">{pickCounts.get(song.id)} {pickCounts.get(song.id) === 1 ? 'pick' : 'picks'}</span>
                    )}
                    {rank && <span className="explorer-song-rank">#{rank}</span>}
                    {isRejected && <span className="explorer-song-rejected">Rejected</span>}
                    {!locked && !rank && (
                      <button type="button" className="explorer-icon-button explorer-reject is-swipe-instead" aria-label={`${isRejected ? 'Bring back' : 'Reject'} ${song.title}`} title={isRejected ? 'Bring back' : 'Reject'} onClick={() => rejectOrRestore(song, [song.id])}>
                        <Icon name={isRejected ? 'undo' : 'close'} />
                      </button>
                    )}
                    {!locked && (
                      <button
                        type="button"
                        className={`song-add-button explorer-add${rank ? ' is-added' : ''}`}
                        aria-pressed={!!rank}
                        aria-label={rank ? `Take ${song.title} out of my list` : `Add ${song.title} to my list`}
                        onClick={() => change((l) => (rank ? removeSong(l, song.id) : addSongs(l, [song.id])))}
                      >
                        <Icon name={rank ? 'check' : 'plus'} />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && (
            <p className="explorer-empty">
              No songs match.{' '}
              {(filters.length > 0 || term || hideRejected) && <button type="button" className="explorer-link" onClick={() => { setFilters([]); setSearch(''); setHideRejected(false); }}>Show all songs</button>}
            </p>
          )}
          <ExplorerToTop label="Back to the top of All songs" />
        </section>

        <section className={`explorer-mine${view === 'list' ? '' : ' is-hidden-phone'}`} aria-label="My list">
          <div className="explorer-panel-head">
            <h3 className="explorer-panel-title">My list <span>{list.songs.length}</span></h3>
            {(!locked || list.songs.length > 0) && (
              <div className="explorer-list-tools">
                <span className={`explorer-save is-${saveState}`} role="status">
                  {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? <><Icon name="check" /> Saved</> : ''}
                </span>
                {list.songs.length > 0 && <ExplorerCopy songs={rankedSongs} look="small" />}
                {!locked && <button type="button" className="explorer-secondary is-small" disabled={!canUndo} aria-label="Undo" title="Undo" onClick={undo}><Icon name="undo" /></button>}
              </div>
            )}
          </div>
          {saveState === 'error' && (
            <p className="explorer-error" role="alert">{saveError}{!isGuest && <> <button type="button" className="explorer-link" onClick={() => void retrySave()}>Try again</button></>}</p>
          )}

          {list.songs.length === 0 ? (
            <div className="explorer-empty">
              <p><strong>Nothing saved yet.</strong></p>
              {!locked && <>
                <p>Tap <Icon name="plus" /> on any song you like. Don't be picky, you can cut them down later.</p>
                <div className="explorer-empty-actions">
                  <button type="button" className="explorer-cta is-phone" onClick={() => showView('songs')}>Find songs</button>
                  <button type="button" className="explorer-secondary" onClick={() => setPasting(true)}>Paste a list</button>
                  {bringInButton('explorer-secondary')}
                </div>
              </>}
            </div>
          ) : (
            <>
              {canPlay && openCount >= MIN_FACE_OFF && (
                <button type="button" className="explorer-decide" onClick={() => setFacingOff(true)}>
                  <span className="explorer-decide-text"><strong>Can't decide?</strong><span>Face-off <Icon name="arrow-right" /></span></span>
                  <span className="explorer-decide-art">
                    {contenders.map((song) => (song.thumbnail ? <img key={song.id} src={song.thumbnail} alt="" /> : <span key={song.id}><Icon name="music" /></span>))}
                    <VsBadge />
                  </span>
                </button>
              )}
              {!locked && !knowsMySwipe && (
                <p className="explorer-swipe-tip"><Icon name="swipe-either" /> <span><span className="is-touch">Swipe</span><span className="is-keys">Drag</span> left to take out{canLock && ', right to lock in place'}</span></p>
              )}
              <ExplorerRanking ids={list.songs} songById={songById} locked={locked} held={held} canLock={canLock} onLock={onLock} swipe={locked ? undefined : swipeMine} onMove={onMove} onRemove={onRemove} onMoreFor={setMovingId} underTen={sendVotes} />
              {list.songs.length < TEN && !locked && <p className="explorer-togo">{TEN - list.songs.length} more to fill your ten</p>}
              <div className="explorer-list-end">
                {list.songs.length <= TEN && sendVotes}
                <ExplorerCopy songs={rankedSongs} look={isGuest ? 'main' : 'plain'} />
                {isGuest && !locked && onLoginClick && (
                  <p className="explorer-send-state">Playing along here? <button type="button" className="explorer-link" onClick={onLoginClick}>Log in or join</button> to make these your votes.</p>
                )}
              </div>
            </>
          )}

          {list.cut.length > 0 && (
            <details className="explorer-cut">
              <summary>Rejected songs ({list.cut.length})</summary>
              <ul>
                {list.cut.map((id) => {
                  const song = songById.get(id)!;
                  return (
                    <li key={id} className="explorer-cut-song">
                      <SongArtwork song={song} className="w-9 h-9 rounded" />
                      <span className="explorer-song-text">
                        <span className="explorer-song-title">{song.title}</span>
                        <span className="explorer-song-artist">{song.artist}</span>
                      </span>
                      {!locked && <button type="button" className="explorer-secondary is-small" aria-label={`Put ${song.title} back`} onClick={() => change((l) => addSongs(l, [id]))}>Put back</button>}
                    </li>
                  );
                })}
              </ul>
              {!locked && <button type="button" className="explorer-link" onClick={() => change((l) => ({ ...l, cut: EMPTY_LIST.cut }))}>Clear rejected songs</button>}
            </details>
          )}
          <ExplorerToTop label="Back to the top of My list" />
        </section>
      </div>

      {wiped && (
        <div className="explorer-swiped" role="status">
          <span className="explorer-swiped-text"><strong>All reset.</strong> Every song is back and your list is empty.</span>
          <button type="button" onClick={() => { change((l) => addSongs(wiped, l.songs)); setWiped(null); }}><Icon name="undo" /> Undo</button>
        </div>
      )}
      {filtering && (
        <ExplorerSheet title="Sort and filter" onClose={() => setFiltering(false)}>
          <div className="explorer-filters">
            <h4 id="explorer-sort-by">Sort by</h4>
            <div className="song-sort" role="radiogroup" aria-labelledby="explorer-sort-by">
              {SORTS.map(({ value, label }) => (
                <button key={value} type="button" role="radio" aria-checked={sort === value} className={`song-sort-option${sort === value ? ' is-active' : ''}`} onClick={() => setSort(value)}>
                  {label}
                </button>
              ))}
            </div>
            {!locked && <p className="explorer-filters-tip"><SwipeTip byArtist={sort === 'artist'} />.</p>}
            <h4 id="explorer-only-show">Only show</h4>
            <div className="song-sort" role="group" aria-labelledby="explorer-only-show">
              {FILTERS.filter((f) => f.value !== 'unheard' || progress.available).map(({ value, label }) => {
                const on = filters.includes(value);
                return (
                  <button key={value} type="button" aria-pressed={on} className={`song-sort-option${on ? ' is-active' : ''}`} onClick={() => setFilters(on ? filters.filter((f) => f !== value) : [...filters, value])}>
                    {label}
                  </button>
                );
              })}
            </div>
            {rejected.size > 0 && (
              <label className="explorer-hide">
                Hide {rejected.size.toLocaleString()} rejected {rejected.size === 1 ? 'song' : 'songs'}
                <input type="checkbox" role="switch" checked={hideRejected} onChange={(e) => setHideRejected(e.target.checked)} />
              </label>
            )}
            {!locked && (rejected.size > 0 || list.songs.length > 0) && (
              <button type="button" className="explorer-reset" onClick={() => { setFiltering(false); setResetting(true); }}><Icon name="refresh" /> Reset My list and rejected songs</button>
            )}
          </div>
          <div className="explorer-sheet-actions">
            <button type="button" className="explorer-cta" onClick={() => setFiltering(false)}>
              {shown.length === 0 ? 'No songs match' : `Show ${shown.length.toLocaleString()} ${shown.length === 1 ? 'song' : 'songs'}`}
            </button>
          </div>
        </ExplorerSheet>
      )}
      {done && sameList(list, done.after) && (
        <div className="explorer-swiped" role="status">
          <span className="explorer-swiped-text">{done.text}</span>
          <button type="button" onClick={() => { undo(); setDone(null); }}><Icon name="undo" /> Undo</button>
        </div>
      )}
      {resetting && (
        <ExplorerSheet title="Reset everything?" onClose={() => setResetting(false)}>
          <p>This will:</p>
          <ul className="explorer-reset-list">
            {list.songs.length > 0 && <li><strong>Wipe My list</strong> ({list.songs.length.toLocaleString()} {list.songs.length === 1 ? 'song' : 'songs'}, and their order)</li>}
            {list.cut.length > 0 && <li><strong>Bring back {list.cut.length === 1 ? 'the song' : `all ${list.cut.length.toLocaleString()} songs`}</strong> you've rejected</li>}
          </ul>
          {!isGuest && <p>Votes you've already made on Mates &amp; Picks won't change.</p>}
          <div className="explorer-sheet-actions">
            <button type="button" className="explorer-secondary" onClick={() => setResetting(false)}>Cancel</button>
            <button type="button" className="explorer-cta is-danger" onClick={reset}>Reset</button>
          </div>
        </ExplorerSheet>
      )}
      {swiped && (
        <div className="explorer-swiped" role="status">
          <span className="explorer-swiped-text">
            {swiped.did === 'nothing'
              ? <><strong>{swiped.song.title}</strong> is in your list. Take it out first if you want to reject it.</>
              : <><strong>{swiped.did === 'reject' ? 'Rejected' : 'Brought back'}</strong> {swiped.ids.length > 1 ? `${swiped.ids.length} songs by ${swiped.song.artist}` : swiped.song.title}</>}
          </span>
          {swiped.did !== 'nothing' && <button type="button" onClick={undoSwipe}><Icon name="undo" /> Undo</button>}
        </div>
      )}
      {listening && (
        <ExplorerListen
          {...listening}
          only={[...FILTERS.filter((f) => filters.includes(f.value) && f.value !== 'unsaved' && f.value !== 'unheard').map((f) => f.label), ...(term ? [`“${search.trim()}”`] : [])].join(', ') || undefined}
          unsaved={progress.unsaved}
          onHeard={markHeard}
          onUnheard={progress.forgetHeard}
          onAdd={(id) => change((l) => addSongs(l, [id]))}
          onReject={(id) => change((l) => cutSongs(l, [id]))}
          onUndo={undo}
          onClose={() => setListening(null)}
        />
      )}
      {facingOff && (
        <ExplorerFaceOff
          ids={list.songs}
          held={held}
          songById={songById}
          progress={progress}
          onReorder={(ids) => change((l) => ({ ...l, songs: ids }))}
          onTakeOut={(id) => change((l) => removeSong(l, id))}
          onPutBack={(id, rank) => change((l) => moveSong(addSongs(l, [id]), id, rank))}
          onWaiting={(waiting) => setWaiting(userId, waiting)}
          onClose={() => setFacingOff(false)}
        />
      )}
      {pasting && <ExplorerPaste songs={songs} have={list.songs} onAdd={(ids) => { change((l) => addSongs(l, ids)); setView('list'); }} onClose={() => setPasting(false)} />}
      {voting !== null && !isGuest && !locked && <ExplorerVotes ten={ten} ranked={list.songs} songById={songById} mates={editableMates} startOn={voting || me?.id} onClose={() => { setVoting(null); if (ten.length === 0) showView('songs'); }} />}
      {bringing !== null && canBringIn && (
        <ExplorerBringIn
          list={list}
          songById={songById}
          mates={editableMates}
          startOn={bringing || (me?.votes.length ? me : editableMates.find((m) => m.votes.length > 0))?.id}
          onBringIn={onBringIn}
          onClose={() => setBringing(null)}
        />
      )}
      {moving && movingRank && (
        <ExplorerSheet title={moving.title} onClose={() => setMovingId(null)}>
          <p className="explorer-paste-hint">By <strong>{moving.artist}</strong>. {held.has(moving.id) ? 'Locked at' : 'It\'s'} number {movingRank} of {list.songs.length}.</p>
          <div className="explorer-move-link"><SongSpotify song={moving} /></div>
          {!locked && held.has(moving.id) && (
            <div className="explorer-move-options">
              <button type="button" className="explorer-secondary" onClick={() => { onLock(moving.id); setMovingId(null); }}><Icon name="lock" /> Unlock it</button>
              <button type="button" className="explorer-secondary" onClick={() => { onRemove(moving.id); setMovingId(null); }}><Icon name="close" /> Take it out of my list</button>
            </div>
          )}
          {!locked && !held.has(moving.id) && (
            <>
              <div className="explorer-move-options">
                <button type="button" className="explorer-secondary" disabled={movingRank === 1} onClick={() => moveTo(1)}>To the top</button>
                {canLock && <button type="button" className="explorer-secondary" onClick={() => { onLock(moving.id); setMovingId(null); }}><Icon name="lock" /> Lock it at number {movingRank}</button>}
                {movingRank > TEN && <button type="button" className="explorer-secondary" onClick={() => moveTo(TEN)}>Into my ten, at number 10</button>}
                {movingRank <= TEN && list.songs.length > TEN && <button type="button" className="explorer-secondary" onClick={() => moveTo(TEN + 1)}>Just under the line</button>}
                <button type="button" className="explorer-secondary" disabled={movingRank === list.songs.length} onClick={() => moveTo(list.songs.length)}>To the bottom</button>
                <button type="button" className="explorer-secondary" onClick={() => { onRemove(moving.id); setMovingId(null); }}><Icon name="close" /> Take it out of my list</button>
              </div>
              <form
                className="explorer-move-number"
                onSubmit={(e) => {
                  e.preventDefault();
                  const rank = Number(new FormData(e.currentTarget).get('rank'));
                  if (rank) moveTo(rank);
                }}
              >
                <label htmlFor="explorer-move-rank">To number</label>
                <input id="explorer-move-rank" name="rank" type="number" inputMode="numeric" min={1} max={list.songs.length} required />
                <button type="submit" className="explorer-cta">Move</button>
              </form>
            </>
          )}
        </ExplorerSheet>
      )}
    </div>
  );
};
