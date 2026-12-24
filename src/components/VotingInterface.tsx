import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useCountdownSettings } from '../hooks/useCountdownSettings';
import { useApp } from '../context/AppContext';
import type { FamilyMember, Song } from '../types';
import { SongArtwork } from './SongArtwork';
import { useCountdown } from '../hooks/useCountdownSettings';
import { SongsReleaseCountdown } from './SongsReleaseCountdown';
import { TRIPLEJ_VOTING_CLOSES_AT, TRIPLEJ_VOTING_URL } from '../utils/songsRelease';
import { Icon } from './icons/Icon';
import { AddSongModal } from './AddSongModal';
import { PartyManager } from './PartyManager';
import { MyLoginCard } from './MyLoginCard';
import { useAuth } from '../context/AuthContext';
import { ThisIsMe } from './ThisIsMe';
import { useMyMate } from '../hooks/useMyMate';
import { MateAvatar } from './MateAvatar';
import { AvatarEditor } from './AvatarEditor';
import { useGroupView } from '../hooks/useGroupView';
import { WINNER_PICK_BONUS } from '../utils/scoring';
import { MAX_MATE_NAME_LENGTH } from '../utils/mateName';
import type { ExplorerJob } from './Explorer';
import { useExplorerAvailable } from '../hooks/useExplorerList';
import { hasFullTopTen } from '../utils/fullTopTen';

/** How the Find songs list is ordered. Remembered per browser. */
type SongSort = 'artist' | 'title' | 'popular';
const SONG_SORTS: { value: SongSort; label: string }[] = [
  { value: 'artist', label: 'Artist' },
  { value: 'title', label: 'Song' },
  { value: 'popular', label: 'Most picked' },
];
const SONG_SORT_KEY = 'fairest100_song_sort';
const readSongSort = (): SongSort => {
  try {
    const saved = localStorage.getItem(SONG_SORT_KEY);
    return SONG_SORTS.some((s) => s.value === saved) ? (saved as SongSort) : 'artist';
  } catch {
    return 'artist';
  }
};
const compareText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });


export const VotingInterface: React.FC<{
  /** Songs that just came over from an Explorer list made before logging in */
  explorerCarried?: number;
  /** Opens Song Explorer to copy songs to or from one mate's picks */
  onExplorer?: (job: ExplorerJob) => void;
}> = ({ explorerCarried = 0, onExplorer }) => {
  const {
    songs,
    familyMembers,
    groups,
    groupsAvailable,
    setMateInGroup,
    countdownResults,
    hottest200Results,
    addFamilyMember,
    updateFamilyMember,
    removeFamilyMember,
    generateLabel,
    generateMusicTaste,
    isGeneratingProfiles,
    canRegenerateLabel,
    canRegenerateMusicTaste,
    canRegenerateMateProfile,
    regenerateMateProfiles,
    getProfileForMember,
    winnerPickAvailable,
    setWinnerPick,
    avatarsAvailable,
  } = useApp();
  // maxMates: mates a player can add besides themselves (10, or fewer from their join link; the
  // database checks the same in guard_player_mates). partyLocked: their join link keeps them in its party.
  const [myMateId] = useMyMate();
  const explorerAvailable = useExplorerAvailable();
  const { isStaff, isAdmin, isPlayer, userId, displayName, username, maxMates, partyLocked, homePartyId, picksDueAt } = useAuth();
  const soloLogin = isPlayer && maxMates === 0;
  const [newMemberName, setNewMemberName] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);
  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [addingSong, setAddingSong] = useState(false);
  // Who's playing party filter
  // null = follow the party picked on Home (until they choose here). Several parties ticked on
  // Home count as none, so the list shows All parties and the add form asks for a party.
  const [chosenParty, setMateParty] = useState<string | null>(null);
  const { selectedGroup: homeParty } = useGroupView();
  const mateParty = chosenParty ?? homeParty?.id ?? '';
  // Party a new mate goes into (always one). null = the party shown in Who's playing (so they show up in the list)
  const [chosenAddParty, setAddParty] = useState<string | null>(null);
  // Mates whose winner tip was skipped this visit, so their finished picks show without it
  const [skippedWinner, setSkippedWinner] = useState<string[]>([]);
  // Phones show one panel at a time: the song finder or the mate's picks (desktop shows both)
  const [pickView, setPickView] = useState<'find' | 'picks'>('find');
  const [songSort, setSongSort] = useState<SongSort>(readSongSort);
  const changeSongSort = (sort: SongSort) => {
    setSongSort(sort);
    try { localStorage.setItem(SONG_SORT_KEY, sort); } catch { /* private mode: just don't remember */ }
  };
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);
  const [editingName, setEditingName] = useState('');
  const [lockOverridden, setLockOverridden] = useState(false);
  // Regenerate AI profiles for the whole mates list
  const [regenProgress, setRegenProgress] = useState<string>('');
  // Which AI profiles button is running, so its own label shows the progress
  const [regenRun, setRegenRun] = useState<'new' | 'all' | null>(null);
  const [regenNotice, setRegenNotice] = useState('');

  const countdown = useCountdown();
  const { countdownDate } = useCountdownSettings();
  // Mate just added, so it can be opened for picking once it arrives from the database
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [joiningShown, setJoiningShown] = useState(false);
  const [scrollToPanel, setScrollToPanel] = useState(false);
  // A player lands straight on their own picks, once
  const [autoOpened, setAutoOpened] = useState(false);

  // Admin and Host look after every mate. A player sees (and the database lets them change)
  // only the mates their login added, themselves first.
  const canEdit = (member: FamilyMember) => isStaff || (!!userId && member.ownerId === userId);
  const myMates = isStaff
    ? familyMembers
    : familyMembers
        .filter((m) => !!userId && m.ownerId === userId)
        .sort((a, b) => Number(b.userId === userId) - Number(a.userId === userId));
  // Players see their own mates up top and everyone else's below (view only); Admin/Host already see everyone
  const otherMates = isStaff ? [] : familyMembers.filter((m) => !myMates.includes(m));
  const partyFilter = groupsAvailable ? groups.find((g) => g.id === mateParty) : undefined;
  // A player's own mate always shows, whatever party is picked
  const showsMate = (m: FamilyMember) =>
    !partyFilter || partyFilter.memberIds.includes(m.id) || (isPlayer && !!userId && m.userId === userId);
  const shownMine = myMates.filter(showsMate);
  const shownOthers = otherMates.filter(showsMate);
  const filtering = !!partyFilter;
  const showPartyFilter = groupsAvailable && groups.length > 0;
  // Parties a new mate can go straight into: Admin/Host any, players their own or any that isn't closed.
  // A player kept in their join link's party: only that one, and new mates always go into it.
  const joinableParties = !groupsAvailable
    ? []
    : isPlayer && partyLocked
      ? groups.filter((g) => g.id === homePartyId)
      : groups.filter((g) => isStaff || (!!userId && g.ownerId === userId) || !g.closed);
  const addParty = isPlayer && partyLocked
    ? (joinableParties[0]?.id ?? '')
    : chosenAddParty ?? (joinableParties.some((g) => g.id === mateParty) ? mateParty
      // Only one to choose from: no need to ask
      : joinableParties.length === 1 ? joinableParties[0].id : '');
  const addPartyGroup = joinableParties.find((g) => g.id === addParty);
  // Everyone is in at least one party (supabase-require-party.sql): nobody can be added until one is chosen
  const noPartyToJoin = groupsAvailable && joinableParties.length === 0;
  const me = isPlayer ? familyMembers.find((m) => !!userId && m.userId === userId) : undefined;
  // Their own mate doesn't count: themselves plus up to 10 others
  const atMateLimit = isPlayer && myMates.filter((m) => m.userId !== userId).length >= maxMates;
  const myName = displayName || username || 'Me';
  // AI profiles are only for mates with all 10 picks in
  const fullMates = myMates.filter(hasFullTopTen);
  const matesStillPicking = myMates.length - fullMates.length;
  const matesReadyForProfile = fullMates.filter((m) => canRegenerateMateProfile(m.id));
  const matesOnCooldown = fullMates.length - matesReadyForProfile.length;
  // A player whose join link allows no extra mates only has themselves: Manage member (the pencil) does it
  const showProfileButtons = myMates.some((m) => m.votes.length > 0) && !(isPlayer && maxMates === 0 && myMates.length <= 1);
  const hasNoProfile = (m: FamilyMember) => {
    const p = getProfileForMember(m.id);
    return !p?.label && !p?.musicTasteDescription;
  };
  const matesNeedingProfile = matesReadyForProfile.filter(hasNoProfile);
  // Nobody here has a nickname or profile yet: there's nothing to redo, so only the Generate button shows
  const noProfilesYet = fullMates.every(hasNoProfile);

  const handleRegenerateProfiles = async (run: 'new' | 'all') => {
    setRegenNotice('');
    setRegenRun(run);
    const result = await regenerateMateProfiles(
      (run === 'new' ? matesNeedingProfile : matesReadyForProfile).map((m) => m.id),
      (done, total, name) => setRegenProgress(done < total ? `Making ${done + 1} of ${total} (${name})…` : '')
    );
    setRegenRun(null);
    setRegenProgress('');
    const parts = [`New nicknames and profiles for ${result.regenerated} ${result.regenerated === 1 ? 'mate' : 'mates'}.`];
    if (result.failed.length) parts.push(`Couldn't do ${result.failed.join(', ')}.`);
    setRegenNotice(parts.join(' '));
  };

  const countdownUnderway =
    (countdown.isEnabled && countdown.isStarted) ||
    countdownResults.length > 0 ||
    hottest200Results.length > 0;
  const votesLocked = countdownUnderway && !lockOverridden;
  // A player whose own mate isn't on the list (never added, or taken out): every prompt asks them to add themselves
  const needsMe = isPlayer && !me && !countdownUnderway;

  // Ref for scrolling to voting panel
  const votingPanelRef = useRef<HTMLDivElement>(null);

  // Top 10 full but no winner tipped yet: the board turns gold and asks for one before showing the finished list
  const waitingOnWinner = (member: FamilyMember) =>
    winnerPickAvailable &&
    !votesLocked &&
    canEdit(member) &&
    member.votes.length >= 10 &&
    !member.winnerSongId &&
    !skippedWinner.includes(member.id);

  const showFinishedPicks = () => {
    setPickView('picks');
    // Phones: the crown tapped may be well down the song list, so bring the finished list into view
    if (window.matchMedia('(max-width: 1023px)').matches) {
      setTimeout(() => votingPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
  };

  const handleEditVotes = (member: FamilyMember) => {
    setSelectedMember(member);
    // Opening a mate the party dropdown is hiding (e.g. from "Pick for …") shows everyone again
    if (!showsMate(member)) setMateParty('');
    // Someone else's mate opens on their picks to look at; a finished top 10 too
    // (a full top 10 still waiting on a winner tip opens on the songs, crowns at the ready)
    setPickView(!canEdit(member) || (member.votes.length >= 10 && !waitingOnWinner(member)) ? 'picks' : 'find');

    // Scroll to voting panel on mobile
    setTimeout(() => {
      votingPanelRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }, 100);
  };

  const addMate = async (name: string, isMe = false) => {
    if (!name.trim() || adding) return;
    if (groupsAvailable && !addPartyGroup) {
      if (!noPartyToJoin) setAddError(`Choose a party for ${isMe ? 'yourself' : name.trim()} first.`);
      return;
    }
    setAdding(true);
    setAddError('');
    try {
      const id = await addFamilyMember({ name: name.trim() }, { isMe, userId: userId ?? undefined, groupId: addPartyGroup?.id });
      setPendingId(id);
      setNewMemberName('');
    } catch (err) {
      const message = (err as { message?: string })?.message ?? '';
      setAddError(/up to \d+ mates|just for you/.test(message)
        ? maxMates === 0 ? 'This login is just for you, so it can\'t add other mates.' : `You can add up to ${maxMates} ${maxMates === 1 ? 'mate' : 'mates'}, plus yourself.`
        : 'Could not add that mate. Please try again.');
    } finally {
      setAdding(false);
    }
  };

  // A player who types their own name (or username) while not on the list yet is adding themselves
  const isOwnName = (name: string) => {
    const typed = name.trim().toLowerCase();
    return !!typed && [displayName, username].some((n) => !!n && n.trim().toLowerCase() === typed);
  };
  const handleAddMember = () => addMate(newMemberName, needsMe && isOwnName(newMemberName));
  const addMe = () => addMate(myName, true);

  // Open a newly added mate straight away, so the next step (picking songs) is right there.
  // Worked out during render (not in an effect) once the new row arrives from the database.
  if (pendingId) {
    const added = familyMembers.find((m) => m.id === pendingId);
    if (added) {
      setPendingId(null);
      setSelectedMember(added);
      // A new mate who didn't go into the party being shown would vanish from the list
      if (!showsMate(added) && addParty !== mateParty) setMateParty('');
      setScrollToPanel(true);
    }
  }
  // A player who has just joined goes straight to their own picks
  if (!autoOpened && me && !selectedMember) {
    setAutoOpened(true);
    if (me.votes.length < 10) setSelectedMember(me);
  }
  useEffect(() => {
    if (!scrollToPanel) return;
    votingPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
     
    setScrollToPanel(false);
  }, [scrollToPanel]);

  const handleStartEdit = (member: FamilyMember) => {
    setEditingMember(member);
    setEditingName(member.name);
  };

  const handleSaveEdit = () => {
    if (!editingMember) return;
    if (editingName.trim() && editingName !== editingMember.name) {
      const updatedMember = {
        ...editingMember,
        name: editingName.trim(),
      };
      updateFamilyMember(updatedMember);
      if (selectedMember?.id === editingMember.id) {
        setSelectedMember(updatedMember);
      }
    }
    setEditingMember(null);
    setEditingName('');
  };

  const handleCancelEdit = () => {
    setEditingMember(null);
    setEditingName('');
  };

  const handleGenerateNickname = async () => {
    if (!editingMember) return;

    try {
      await generateLabel(editingMember.id);
      // Success - profile will update via real-time subscription
    } catch (error) {
      console.error('Failed to generate nickname:', error);
      // Error is already shown via profileError in context
    }
  };

  /** First time: nickname + profile from one call, saved together */
  const handleGenerateBoth = async () => {
    if (!editingMember) return;
    await regenerateMateProfiles([editingMember.id]);
  };

  const handleGenerateProfile = async () => {
    if (!editingMember) return;

    try {
      await generateMusicTaste(editingMember.id);
      // Success - profile will update via real-time subscription
    } catch (error) {
      console.error('Failed to generate profile:', error);
      // Error is already shown via profileError in context
    }
  };

  const handleDeleteMember = (member: FamilyMember) => {
    const confirmed = window.confirm(
      member.userId && member.userId === userId
        ? 'Take yourself out of this season? Your picks go too. Your login stays, so you can add yourself back.'
        : `Are you sure you want to delete ${member.name}? This will remove all their votes.`
    );
    if (confirmed) {
      removeFamilyMember(member.id);
      if (selectedMember?.id === member.id) {
        setSelectedMember(null);
      }
    }
  };

  const handleToggleSong = (songId: string) => {
    if (!selectedMember || votesLocked || !canEdit(selectedMember)) return;

    const existingVote = selectedMember.votes.find((v) => v.songId === songId);

    if (existingVote) {
      // Remove vote and re-rank remaining votes
      const filteredVotes = selectedMember.votes.filter((v) => v.songId !== songId);
      const rerankedVotes = filteredVotes
        .sort((a, b) => a.rank - b.rank)
        .map((vote, index) => ({ ...vote, rank: index + 1 }));

      const updatedMember = {
        ...selectedMember,
        votes: rerankedVotes,
      };
      updateFamilyMember(updatedMember);
      setSelectedMember(updatedMember);
    } else {
      // Add vote if less than 10
      if (selectedMember.votes.length < 10) {
        const updatedMember = {
          ...selectedMember,
          votes: [
            ...selectedMember.votes,
            { songId, rank: selectedMember.votes.length + 1 },
          ],
        };
        updateFamilyMember(updatedMember);
        setSelectedMember(updatedMember);
        // Full: show the finished list, unless a winner tip is still to come (then stay on the songs)
        if (updatedMember.votes.length === 10 && !waitingOnWinner(updatedMember)) setPickView('picks');
      }
    }
  };

  const handleWinnerPick = (songId: string) => {
    if (!selectedMember || votesLocked || !canEdit(selectedMember)) return;
    const winnerSongId = selectedMember.winnerSongId === songId ? undefined : songId;
    setWinnerPick(selectedMember.id, winnerSongId ?? null);
    setSelectedMember({ ...selectedMember, winnerSongId });
    // That was the last step: on to the finished list
    if (winnerSongId && waitingOnWinner(selectedMember)) showFinishedPicks();
  };

  const skipWinnerTip = () => {
    if (!selectedMember) return;
    setSkippedWinner((ids) => [...ids, selectedMember.id]);
    showFinishedPicks();
  };

  const winnerPickSong = (member: FamilyMember) =>
    member.winnerSongId ? songs.find((s) => s.id === member.winnerSongId) : undefined;

  // How many mates have each song in their top 10, for the Most picked sort
  const pickCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const member of familyMembers) {
      for (const vote of member.votes) counts.set(vote.songId, (counts.get(vote.songId) ?? 0) + 1);
    }
    return counts;
  }, [familyMembers]);

  const filteredSongs = useMemo(() => {
    const term = searchTerm.toLowerCase();
    const byArtist = (a: Song, b: Song) => compareText(a.artist, b.artist) || compareText(a.title, b.title);
    const byTitle = (a: Song, b: Song) => compareText(a.title, b.title) || compareText(a.artist, b.artist);
    const compare =
      songSort === 'title'
        ? byTitle
        : songSort === 'popular'
        ? (a: Song, b: Song) => (pickCounts.get(b.id) ?? 0) - (pickCounts.get(a.id) ?? 0) || byArtist(a, b)
        : byArtist;
    return songs
      .filter((song) => song.title.toLowerCase().includes(term) || song.artist.toLowerCase().includes(term))
      .sort(compare);
  }, [songs, searchTerm, songSort, pickCounts]);

  const selectedSongIds = selectedMember?.votes.map((v) => v.songId) || [];
  // Anyone signed in can add a missing song; players only until the countdown starts, and
  // not from a restricted join link (the database says the same: supabase-limit-song-requests.sql)
  const restrictedLogin = isPlayer && (maxMates < 10 || partyLocked);
  const canAddSongs = isStaff || (isPlayer && !countdownUnderway && !restrictedLogin);

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-6">
      <div className="picks-intro">
        <h2 className="text-2xl sm:text-3xl font-black mb-1">Mates &amp; Picks</h2>
        <p className="picks-intro-text">
          {soloLogin
            ? needsMe ? 'Add yourself, then pick your 10 songs.' : 'Pick your 10 songs.'
            : needsMe
            ? 'Add yourself first, then pick your 10 songs. You can add mates who don\'t have their own login and pick for them too.'
            : isPlayer
            ? 'Pick your 10 songs. You can add mates who don\'t have their own login and pick for them too.'
            : 'Add everyone who\'s playing, then pick 10 songs for each of them.'}
        </p>
        {!countdownUnderway && (
          <p className="picks-intro-note">
            Picks save as you go. Change them any time until the countdown starts
            {countdownDate ? `, ${countdownDate.toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}.
          </p>
        )}
        {!countdownUnderway && explorerAvailable && songs.length > 0 && (
          <p className="picks-intro-note">
            {explorerCarried > 0
              ? <>Your Song Explorer list came with you. <a href="#explorer" className="picks-intro-link">Open it</a> to make your ten your votes.</>
              : <>Not sure yet? <a href="#explorer" className="picks-intro-link">Try Song Explorer</a> to save as many songs as you like and rank them down to ten.</>}
          </p>
        )}
        {/* Limited join links: logins with fewer than 2 picks are removed (supabase-add-idle-player-cleanup.sql) */}
        {!countdownUnderway && picksDueAt && myMates.reduce((n, m) => n + m.votes.length, 0) < 2 && (
          <p className="picks-intro-due">
            Spots are limited, so pick at least 2 songs
            {picksDueAt.getTime() > Date.now()
              ? ` by ${picksDueAt.toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
              : ' soon'}{' '}
            to keep yours.
          </p>
        )}
        {Date.now() < TRIPLEJ_VOTING_CLOSES_AT.getTime() && (
          <p className="picks-intro-triplej">
            <Icon name="megaphone" className="picks-intro-triplej-icon" />
            <span>
              Don't forget to cast your real votes on{' '}
              <a href={TRIPLEJ_VOTING_URL} target="_blank" rel="noopener noreferrer">triple j's Hottest 100 site</a>{' '}
              too, before voting closes {TRIPLEJ_VOTING_CLOSES_AT.toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}. It doesn't change anything here.
            </span>
          </p>
        )}
        {!countdownUnderway && (() => {
          // A player's first step is only done once they're on the list themselves
          const hasMates = myMates.length > 0 && !needsMe;
          const allDone = hasMates && myMates.every((m) => m.votes.length === 10);
          const stepState = (i: number) => {
            const done = [hasMates, allDone, hasMates && myMates.every((m) => !!m.winnerSongId)][i];
            const current = [!hasMates, hasMates && !allDone, allDone][i];
            return done ? 'is-done' : current ? 'is-current' : '';
          };
          const labels = [soloLogin ? 'Add yourself' : isPlayer ? 'Add you and your mates' : 'Add mates', soloLogin ? 'Pick 10 songs' : 'Pick 10 songs each', winnerPickAvailable ? 'Tip the #1 (optional)' : "You're done"];
          return (
            <ol className="picks-steps" aria-label="Steps">
              {labels.map((label, i) => (
                <li key={label} className={`picks-step ${stepState(i)}`} aria-current={stepState(i) === 'is-current' ? 'step' : undefined}>
                  <span className="picks-step-dot">{stepState(i) === 'is-done' ? <Icon name="check" /> : i + 1}</span>
                  <span>{label}</span>
                </li>
              ))}
            </ol>
          );
        })()}
      </div>
      <SongsReleaseCountdown className="mb-4 text-gray-600" />

      {countdownUnderway && (
        <div className={`rounded-lg p-3 sm:p-4 mb-4 sm:mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-2 ${
          votesLocked ? 'bg-yellow-50 border-yellow-300' : 'bg-red-50 border-red-300'
        }`}>
          <p className="text-sm font-semibold text-gray-800">
            {votesLocked
              ? <><Icon name="lock" /> Votes are locked — the countdown has started.</>
              : <><Icon name="unlock" /> Votes unlocked for corrections. Changes affect live scores.</>}
          </p>
          {isStaff && <button
            onClick={() => setLockOverridden(!lockOverridden)}
            className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-white transition ${
              votesLocked ? 'bg-gray-600 hover:bg-gray-700' : 'bg-red-500 hover:bg-red-600'
            }`}
          >
            {votesLocked ? 'Unlock for corrections' : 'Re-lock votes'}
          </button>}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-lg p-4 sm:p-6 mb-4 sm:mb-6 border-2 border-primary-200">
        <h3 className="picks-section-title"><span className="picks-section-title-number">1</span> {soloLogin ? 'You' : isPlayer ? 'You and your mates' : 'Who\'s playing?'}</h3>
        <p className="picks-section-hint">
          {soloLogin
            ? needsMe
              ? 'You\'re not on the list yet. Add yourself to pick your songs.'
              : 'This login is just for you. Tap your name to pick your songs.'
            : needsMe
            ? atMateLimit
              ? `You're not on the list yet. You've added ${maxMates} ${maxMates === 1 ? 'mate' : 'mates'}, the most this login can, but you can still add yourself.`
              : 'You\'re not on the list yet. Add yourself first, then any mates who don\'t have their own login.'
            : isPlayer
            ? atMateLimit
              ? `That's the most this login can add (${maxMates} ${maxMates === 1 ? 'mate' : 'mates'}, plus you). Tap a name to pick their songs.`
              : 'Add mates who don\'t have their own login. Tap a name to pick their songs. You can only change the mates you added.'
            : myMates.length === 0
              ? 'Start with your own name, then add your mates one at a time.'
              : 'Add anyone else who\'s playing. Tap a name to pick their songs.'}
        </p>
        {needsMe && (
          <button
            type="button"
            className="picks-add-me mb-3 w-full bg-primary-500 text-white px-4 py-3 rounded-lg hover:bg-primary-600 transition font-bold text-sm sm:text-base disabled:opacity-60"
            disabled={adding || noPartyToJoin}
            onClick={addMe}
          >
            <Icon name="add" /> Add yourself ({myName})
          </button>
        )}
        {!atMateLimit && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); handleAddMember(); }}>
          <input
            type="text"
            id="picks-new-mate"
            placeholder={!isPlayer && myMates.length === 0 ? 'Your name' : needsMe ? "Or a mate's name" : "A mate's name"}
            aria-label="Name"
            className="flex-1 min-w-0 p-2 sm:p-3 border-2 border-gray-300 rounded-lg focus:border-primary-500 focus:outline-none text-sm sm:text-base"
            value={newMemberName}
            maxLength={MAX_MATE_NAME_LENGTH}
            onChange={(e) => setNewMemberName(e.target.value)}
          />
          <button
            type="submit"
            disabled={adding || noPartyToJoin}
            className="bg-primary-500 text-white px-4 sm:px-6 py-2 rounded-lg hover:bg-primary-600 transition font-bold text-sm sm:text-base whitespace-nowrap disabled:opacity-60"
          >
            <Icon name="add" /> Add
          </button>
        </form>}
        {(!atMateLimit || needsMe) && !(isPlayer && partyLocked) && joinableParties.length > 0 && (
          <label className="picks-add-party">
            <span className="picks-add-party-label">Add to</span>
            <select
              className="picks-add-party-select"
              value={addParty}
              onChange={(e) => { setAddParty(e.target.value); setAddError(''); }}
            >
              {!addPartyGroup && <option value="">Choose a party</option>}
              {joinableParties.map((g) => (
                <option key={g.id} value={g.id}>{g.emoji ? `${g.emoji} ` : ''}{g.name}</option>
              ))}
            </select>
          </label>
        )}
        {noPartyToJoin && (!atMateLimit || needsMe) && (
          <p className="picks-add-no-party mt-2 text-sm text-gray-700">
            {isStaff
              ? 'Everyone needs a party. Make one under Parties below, then add mates to it.'
              : 'Everyone needs a party, and there isn\'t one you can join yet. Ask whoever runs your Fairest 100.'}
          </p>
        )}
        {addError && <p className="picks-add-error mt-2 text-sm text-red-600" role="alert">{addError}</p>}
        {showPartyFilter && (
          <div className="picks-mate-filters">
              <select
                className="picks-mate-party"
                aria-label="Show a party"
                value={mateParty}
                onChange={(e) => setMateParty(e.target.value)}
              >
                <option value="">All parties</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.emoji ? `${g.emoji} ` : ''}{g.name} ({g.memberIds.length})</option>
                ))}
              </select>
          </div>
        )}
        <div className="picks-mates-scroll is-capped">
        {shownMine.length > 0 && (
          <ul className="picks-mate-list">
            {shownMine.map((member) => {
              const count = member.votes.length;
              const done = count === 10;
              // Shown although the party picked above doesn't have them (a player's own mate always shows)
              const outside = !!partyFilter && !partyFilter.memberIds.includes(member.id);
              const canJoinShown = outside && canEdit(member) && joinableParties.some((g) => g.id === partyFilter?.id);
              return (
                <li key={member.id} className={`picks-mate ${selectedMember?.id === member.id ? 'is-selected' : ''}${outside ? ' is-outside' : ''}`}>
                  <button type="button" className="picks-mate-main" onClick={() => handleEditVotes(member)}>
                    <MateAvatar member={member} className="picks-mate-avatar" />
                    <span className="picks-mate-name">
                      {member.name}
                      {member.id === myMateId && <span className="picks-mate-you">You</span>}
                      {winnerPickAvailable && member.winnerSongId && <span className="ml-1"><Icon name="crown" title="Winner tipped" /></span>}
                    </span>
                    <span className={`picks-mate-status ${done ? 'is-done' : ''}`}>
                      {done ? <><Icon name="check" /> All set</> : count === 0 ? 'Pick songs' : `${count} of 10`}
                    </span>
                    <span className="picks-mate-bar"><span className={`picks-mate-bar-fill block ${done ? 'is-done' : ''}`} style={{ width: `${count * 10}%` }} /></span>
                  </button>
                  <button
                    onClick={() => handleStartEdit(member)}
                    className="text-blue-600 hover:text-blue-800 p-2 rounded-lg hover:bg-blue-50"
                    title="Picture, name or AI profile"
                    aria-label={`Manage ${member.name}`}
                  >
                    <Icon name="edit" />
                  </button>
                  <button
                    onClick={() => handleDeleteMember(member)}
                    className="text-red-600 hover:text-red-800 p-2 rounded-lg hover:bg-red-50"
                    title="Delete"
                    aria-label={`Delete ${member.name}`}
                  >
                    <Icon name="close" />
                  </button>
                  {outside && partyFilter && (
                    <div className="picks-mate-outside">
                      <span>{member.userId === userId ? 'You\'re' : `${member.name.trim().split(/\s+/)[0]}'s`} not in {partyFilter.name}</span>
                      {canJoinShown && (
                        <button
                          type="button"
                          className="picks-mate-outside-join"
                          disabled={joiningShown}
                          onClick={async () => {
                            setJoiningShown(true);
                            setAddError('');
                            try {
                              await setMateInGroup(partyFilter.id, member.id, true);
                            } catch {
                              setAddError(`Couldn't add ${member.name} to ${partyFilter.name}. Please try again.`);
                            } finally {
                              setJoiningShown(false);
                            }
                          }}
                        >
                          <Icon name="add" /> Join
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {shownOthers.length > 0 && (
          <div className="picks-others">
            <h4 className="picks-others-title">Everyone else <span>({filtering ? `${shownOthers.length} of ${otherMates.length}` : otherMates.length})</span></h4>
            <p className="picks-others-hint">Tap a name to see their picks.</p>
            <ul className="picks-mate-list">
              {shownOthers.map((member) => {
                const count = member.votes.length;
                const done = count === 10;
                return (
                  <li key={member.id} className={`picks-mate is-other ${selectedMember?.id === member.id ? 'is-selected' : ''}`}>
                    <button type="button" className="picks-mate-main" onClick={() => handleEditVotes(member)}>
                      <MateAvatar member={member} className="picks-mate-avatar" />
                      <span className="picks-mate-name">
                        {member.name}
                        {member.id === myMateId && <span className="picks-mate-you">You</span>}
                        {winnerPickAvailable && member.winnerSongId && <span className="ml-1"><Icon name="crown" title="Winner tipped" /></span>}
                      </span>
                      <span className={`picks-mate-status ${done ? 'is-done' : ''}`}>
                        {done ? <><Icon name="check" /> All set</> : count === 0 ? 'No picks yet' : `${count} of 10`}
                      </span>
                      <span className="picks-mate-bar"><span className={`picks-mate-bar-fill block ${done ? 'is-done' : ''}`} style={{ width: `${count * 10}%` }} /></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
          {filtering && shownMine.length === 0 && shownOthers.length === 0 && (
            <p className="picks-mate-none">Nobody in {partyFilter?.name} yet.</p>
          )}
        </div>
        {showProfileButtons && (
          <div className="picks-regen">
            {(matesNeedingProfile.length > 0 || noProfilesYet || regenRun === 'new') && (
              <button
                type="button"
                className="picks-regen-button is-new"
                onClick={() => handleRegenerateProfiles('new')}
                disabled={isGeneratingProfiles || matesNeedingProfile.length === 0}
              >
                <Icon name="sparkle" />{' '}
                {regenRun === 'new' && regenProgress
                  ? regenProgress
                  : `Generate new AI profiles${matesNeedingProfile.length > 0 ? ` (${matesNeedingProfile.length})` : ''}`}
              </button>
            )}
            {!noProfilesYet && (
              <button
                type="button"
                className="picks-regen-button"
                onClick={() => handleRegenerateProfiles('all')}
                disabled={isGeneratingProfiles || matesReadyForProfile.length === 0}
              >
                <Icon name="sparkle" />{' '}
                {regenRun === 'all' && regenProgress
                  ? regenProgress
                  : matesReadyForProfile.length === fullMates.length
                    ? `Regenerate AI profiles${fullMates.length > 1 ? ` (${fullMates.length})` : ''}`
                    : `Regenerate AI profiles (${matesReadyForProfile.length} of ${fullMates.length})`}
              </button>
            )}
            <p className="picks-regen-hint">
              {fullMates.length === 0
                ? 'AI profiles unlock once a mate has all 10 picks.'
                : matesReadyForProfile.length === 0
                  ? `Every profile here was made in the last 24 hours, so it's a wait until tomorrow.${isAdmin ? ' You can clear the wait in Settings → AI Prompts.' : ' Only the Admin can clear the wait.'}`
                  : noProfilesYet
                    ? 'Makes a nickname and profile for mates with all 10 picks.'
                    : `${matesNeedingProfile.length > 0 ? "Generate is only for mates who don't have one yet. " : ''}Regenerate redoes everyone with all 10 picks, once a day each.${matesOnCooldown > 0 ? ` ${matesOnCooldown} made in the last 24 hours ${matesOnCooldown === 1 ? 'is' : 'are'} skipped.` : ''}`}
              {fullMates.length > 0 && matesStillPicking > 0 &&
                ` ${matesStillPicking} without all 10 picks ${matesStillPicking === 1 ? 'is' : 'are'} left out.`}
            </p>
            {regenNotice && !regenProgress && <p className="picks-regen-notice" role="status">{regenNotice}</p>}
          </div>
        )}
      </div>
      {!selectedMember && myMates.length > 0 && !votesLocked && (
        <div className="bg-white/70 rounded-xl p-4 sm:p-6 mb-4 sm:mb-6 border-2 border-dashed border-primary-200">
          <h3 className="picks-section-title"><span className="picks-section-title-number">2</span> Pick their songs</h3>
          <p className="picks-section-hint mb-0">Tap a name above to choose their 10 songs.</p>
        </div>
      )}
      {selectedMember && (() => {
        const tipWinner = waitingOnWinner(selectedMember);
        return (
        <div ref={votingPanelRef} className={`picks-board${tipWinner ? ' is-tip-winner' : ''} bg-white rounded-lg shadow-md p-4 sm:p-6 mb-4 sm:mb-6 scroll-mt-4`}>
            <div className="picks-panel-header">
              <h3 className="picks-section-title mb-0"><span className="picks-section-title-number">2</span> Picks for {selectedMember.name}</h3>
              <div className="picks-progress">
                <div className="picks-progress-text">
                  <span>{tipWinner ? '10 of 10 picked. One more thing…' : `${selectedMember.votes.length} of 10 picked`}</span>
                  {!votesLocked && canEdit(selectedMember) && <span className="picks-saved"><Icon name="check" /> Saved</span>}
                </div>
                <div className="picks-progress-bar"><div className="picks-progress-fill" style={{ width: `${selectedMember.votes.length * 10}%` }} /></div>
              </div>
            </div>
            {!canEdit(selectedMember) && (
              <p className="picks-tip mb-0"><Icon name="lock" /> {selectedMember.name} belongs to someone else's login, so you can look but not change.</p>
            )}
            {needsMe && canEdit(selectedMember) && (
              <div className="picks-not-me" role="status">
                <p className="picks-not-me-text">
                  These are {selectedMember.name}'s picks, not yours. You're not on the list yet.
                </p>
                <button type="button" className="picks-not-me-button" onClick={addMe} disabled={adding}>
                  <Icon name="add" /> Add yourself
                </button>
              </div>
            )}
            {tipWinner && (
              <div className="picks-winner-prompt" role="status">
                <span className="picks-winner-prompt-icon" aria-hidden="true"><Icon name="crown" /></span>
                <div className="picks-winner-prompt-body">
                  <p className="picks-winner-prompt-title">Top 10 done! Now tip the #1</p>
                  <p className="picks-winner-prompt-text">
                    Which song does {selectedMember.name.trim().split(/\s+/)[0]} reckon will win? Tap its <Icon name="crown" /> for
                    a <strong>+{WINNER_PICK_BONUS} bonus</strong> if it finishes #1. It can be any song, in their top 10 or not.
                  </p>
                  <button type="button" className="picks-winner-prompt-skip" onClick={skipWinnerTip}>Skip for now</button>
                </div>
              </div>
            )}
            {!tipWinner && !votesLocked && canEdit(selectedMember) && (
              <p className="picks-tip mb-0">
                <Icon name="plus" /> adds a song, <Icon name="check" /> takes it out
                {winnerPickAvailable && <>, <Icon name="crown" /> tips the #1 for +{WINNER_PICK_BONUS}</>}. Order doesn't matter.
              </p>
            )}

            {/* Phones: one panel at a time */}
            {canEdit(selectedMember) && (
            <div className="picks-tabs lg:hidden" role="tablist" aria-label={`Picks for ${selectedMember.name}`}>
              <button
                type="button"
                role="tab"
                aria-selected={pickView === 'find'}
                className={`picks-tab${pickView === 'find' ? ' is-active' : ''}`}
                onClick={() => setPickView('find')}
              >
                <Icon name="music" /> Find songs
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pickView === 'picks'}
                className={`picks-tab${pickView === 'picks' ? ' is-active' : ''}`}
                onClick={() => setPickView('picks')}
              >
                {/* First name only, cut short if it's still long, so the switch never pushes the page wider */}
                <span className="picks-tab-label">{selectedMember.name.trim().split(/\s+/)[0]}'s picks</span>
                <span key={selectedMember.votes.length} className={`picks-tab-count${selectedMember.votes.length === 10 ? ' is-full' : ''}`}>
                  {selectedMember.votes.length}/10
                </span>
              </button>
            </div>
            )}

          <div className={`picks-panels${canEdit(selectedMember) ? '' : ' is-view-only'}`}>
          <div className={`picks-find${pickView === 'find' ? '' : ' is-hidden-phone'}`}>
            <h3 className="picks-panel-title hidden lg:block text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Find songs <span className="text-sm font-semibold text-gray-500">({songs.length.toLocaleString()} eligible)</span></h3>
            <input
              type="search"
              placeholder="Search by song or artist"
              className="w-full p-2 sm:p-3 border border-gray-300 rounded-lg mb-2 sm:mb-3 text-sm sm:text-base"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <div className="song-sort mb-3 sm:mb-4" role="radiogroup" aria-label="Sort songs by">
              <span className="song-sort-label" aria-hidden="true">Sort</span>
              {SONG_SORTS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={songSort === value}
                  className={`song-sort-option${songSort === value ? ' is-active' : ''}`}
                  onClick={() => changeSongSort(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="max-h-[55vh] sm:max-h-[600px] overflow-y-auto space-y-1.5 sm:space-y-2">
              {filteredSongs.length === 0 && searchTerm.trim() && (
                <p className="song-search-empty text-sm text-gray-600 p-3">
                  No songs match "{searchTerm.trim()}".{canAddSongs && ' Is it missing? Add it below.'}
                </p>
              )}
              {filteredSongs.map((song) => {
                const isSelected = selectedSongIds.includes(song.id);
                return (
                  <div
                    key={song.id}
                    className={`flex items-center gap-2 sm:gap-3 p-2 sm:p-3 rounded-lg transition ${
                      isSelected
                        ? 'bg-green-50 border-2 border-green-500'
                        : votesLocked
                        ? 'bg-gray-50 opacity-60'
                        : 'bg-gray-50'
                    }`}
                  >
                    <SongArtwork song={song} className="w-10 h-10 sm:w-12 sm:h-12 rounded" />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-xs sm:text-sm truncate">{song.title}</div>
                      <div className="text-[10px] sm:text-xs text-gray-600 flex items-center gap-1">
                        <span className="truncate">{song.artist}</span>
                        {song.isAustralian && (
                          <span className="bg-primary-500 text-white text-[10px] sm:text-xs font-bold px-1 sm:px-1.5 py-0.5 rounded flex-shrink-0">
                            AUS
                          </span>
                        )}
                      </div>
                    </div>
                    {songSort === 'popular' && (pickCounts.get(song.id) ?? 0) > 0 && (
                      <span className="song-pick-count" title="Mates who have it in their top 10">
                        {pickCounts.get(song.id)} {pickCounts.get(song.id) === 1 ? 'pick' : 'picks'}
                      </span>
                    )}
                    {winnerPickAvailable && (
                      <WinnerPickButton
                        prompt={tipWinner}
                        picked={selectedMember.winnerSongId === song.id}
                        disabled={votesLocked || !canEdit(selectedMember)}
                        onClick={() => handleWinnerPick(song.id)}
                      />
                    )}
                    {votesLocked || !canEdit(selectedMember) ? (
                      isSelected && (
                        <span className="text-green-600 font-bold text-lg sm:text-xl flex-shrink-0"><Icon name="check" /></span>
                      )
                    ) : (
                      <AddSongButton
                        added={isSelected}
                        full={selectedSongIds.length >= 10}
                        songTitle={song.title}
                        onClick={() => handleToggleSong(song.id)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            {canAddSongs && (
              <button
                type="button"
                className="add-missing-song mt-3 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 border-dashed border-primary-400 text-primary-600 font-bold text-sm hover:bg-primary-50"
                onClick={() => setAddingSong(true)}
              >
                <Icon name="add" /> Can't find a song? Add it
              </button>
            )}
          </div>

          <div id="picks-top10" className={`picks-mine bg-gray-900 rounded-lg p-4 sm:p-6${pickView === 'picks' ? '' : ' is-hidden-phone'}`}>
            <h3 className="hidden lg:block text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-white">
              {selectedMember.name}'s Top 10
            </h3>
            {(
              <div className="space-y-1.5 sm:space-y-2">
                {selectedMember.votes.map((vote) => {
                  const song = songs.find((s) => s.id === vote.songId);
                  if (!song) return null;
                  return (
                    <div
                      key={vote.songId}
                      className="flex items-center gap-2 sm:gap-3 p-2 sm:p-3 bg-gray-800 hover:bg-gray-700 rounded-lg transition"
                    >
                      <SongArtwork song={song} className="w-10 h-10 sm:w-12 sm:h-12 rounded" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-xs sm:text-sm truncate text-white">{song.title}</div>
                        <div className="text-[10px] sm:text-xs text-gray-400 flex items-center gap-1">
                          <span className="truncate">{song.artist}</span>
                          {song.isAustralian && (
                            <span className="bg-primary-500 text-white text-[10px] sm:text-xs font-bold px-1 sm:px-1.5 py-0.5 rounded flex-shrink-0">
                              AUS
                            </span>
                          )}
                        </div>
                      </div>
                      {winnerPickAvailable && (
                        <WinnerPickButton
                          dark
                          prompt={tipWinner}
                          picked={selectedMember.winnerSongId === vote.songId}
                          disabled={votesLocked || !canEdit(selectedMember)}
                          onClick={() => handleWinnerPick(vote.songId)}
                        />
                      )}
                      {!votesLocked && canEdit(selectedMember) && (
                        <button
                          onClick={() => handleToggleSong(vote.songId)}
                          className="text-red-400 hover:text-red-300 px-1 sm:px-2 text-lg sm:text-xl"
                        >
                          <Icon name="close" />
                        </button>
                      )}
                    </div>
                  );
                })}
                {!votesLocked && selectedMember.votes.length < 10 && canEdit(selectedMember) && (
                  <button type="button" className="picks-slots-left lg:hidden" onClick={() => setPickView('find')}>
                    <span>
                      {selectedMember.votes.length === 0 ? 'No picks yet' : `${10 - selectedMember.votes.length} to go`}
                    </span>
                    <span className="picks-slots-left-action"><Icon name="music" /> Find songs</span>
                  </button>
                )}
                {!votesLocked && Array.from({ length: 10 - selectedMember.votes.length }, (_, i) => (
                  <div key={`empty-${i}`} className="picks-slot-empty">
                    <span className="picks-slot-number">{selectedMember.votes.length + i + 1}</span>
                    {i === 0 ? 'Tap + on a song to add it here' : 'Empty'}
                  </div>
                ))}
              </div>
            )}
            {onExplorer && explorerAvailable && !votesLocked && !countdownUnderway && canEdit(selectedMember) && (
              <div className="picks-explorer">
                <p>Song Explorer</p>
                <button type="button" onClick={() => onExplorer({ kind: 'send', mateId: selectedMember.id })}>Get from My list</button>
                {selectedMember.votes.length > 0 && <button type="button" onClick={() => onExplorer({ kind: 'bring', mateId: selectedMember.id })}>Copy to My list</button>}
              </div>
            )}
            {winnerPickAvailable && (
              <div className="winner-pick-slot mt-4 sm:mt-6 pt-4 border-t border-gray-700">
                <h4 className="text-sm sm:text-base font-semibold text-white mb-1">
                  <Icon name="crown" /> Winner pick <span className="text-yellow-400">+{WINNER_PICK_BONUS}</span>
                </h4>
                {(() => {
                  const pick = winnerPickSong(selectedMember);
                  if (!pick) {
                    return (
                      <p className="text-gray-400 text-xs sm:text-sm">
                        {votesLocked
                          ? 'No winner picked.'
                          : 'Tap the crown on any song they reckon will be #1. It doesn\'t have to be in their top 10.'}
                      </p>
                    );
                  }
                  return (
                    <div className="flex items-center gap-2 sm:gap-3 p-2 sm:p-3 bg-gray-800 rounded-lg border border-yellow-500/60">
                      <SongArtwork song={pick} className="w-10 h-10 sm:w-12 sm:h-12 rounded" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-xs sm:text-sm truncate text-white">{pick.title}</div>
                        <div className="text-[10px] sm:text-xs text-gray-400 truncate">{pick.artist}</div>
                      </div>
                      {!votesLocked && canEdit(selectedMember) && (
                        <button
                          onClick={() => handleWinnerPick(pick.id)}
                          className="text-red-400 hover:text-red-300 px-1 sm:px-2 text-lg sm:text-xl"
                          title="Clear winner pick"
                        >
                          <Icon name="close" />
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
            {selectedMember.votes.length === 10 && !votesLocked && !tipWinner && canEdit(selectedMember) && (() => {
              // Only point at a mate this login can actually pick for
              const next = myMates.find((m) => m.id !== selectedMember.id && m.votes.length < 10 && canEdit(m));
              const addAnother = () => {
                setSelectedMember(null);
                // To the name box, ready to type
                setTimeout(() => {
                  const input = document.getElementById('picks-new-mate') as HTMLInputElement | null;
                  input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  input?.focus({ preventScroll: true });
                }, 50);
              };
              return (
                <div className="picks-complete">
                  <p className="picks-complete-title"><Icon name="success" /> {selectedMember.name}'s all set</p>
                  <p className="picks-complete-text">
                    {winnerPickAvailable && !selectedMember.winnerSongId ? `No winner tipped. Tap a crown any time before the countdown for +${WINNER_PICK_BONUS}. ` : ''}
                    {needsMe
                      ? 'Now add yourself and pick your own 10.'
                      : next ? `${next.name} still needs picks.` : atMateLimit ? 'That\'s everyone. You\'re done!' : 'Add another mate, or you\'re done.'}
                  </p>
                  <div className="picks-complete-actions">
                    {needsMe && (
                      <button type="button" className="picks-complete-button" onClick={addMe} disabled={adding}>
                        Add yourself <Icon name="arrow-right" />
                      </button>
                    )}
                    {next && (
                      <button type="button" className={needsMe ? 'picks-complete-secondary' : 'picks-complete-button'} onClick={() => handleEditVotes(next)}>
                        Pick for {next.name} <Icon name="arrow-right" />
                      </button>
                    )}
                    {!atMateLimit && (
                      <button type="button" className={next || needsMe ? 'picks-complete-secondary' : 'picks-complete-button'} onClick={addAnother}>
                        Add another mate{!next && <> <Icon name="arrow-right" /></>}
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
          </div>
        </div>
        );
      })()}

      {/* Parties: only worth it with more than two mates (kept if some already exist, so they can be edited or deleted) */}
      {/* Admin/Host can set parties up empty, before anyone's in; players see them once there are 3+ mates */}
      {/* A player kept in their join link's party can't join, leave or make parties, so no panel */}
      {!(isPlayer && partyLocked) && (isStaff || familyMembers.length > 2 || groups.length > 0) && <PartyManager />}

      {isPlayer && <MyLoginCard />}

      {addingSong && (
        <AddSongModal
          initialTitle={filteredSongs.length === 0 ? searchTerm : ''}
          pickFor={
            selectedMember && !votesLocked && canEdit(selectedMember)
              ? {
                  name: selectedMember.name,
                  pickedIds: selectedSongIds,
                  full: selectedSongIds.length >= 10,
                  pick: handleToggleSong,
                }
              : undefined
          }
          onClose={() => setAddingSong(false)}
        />
      )}

      {/* Edit Member Modal */}
      {editingMember && (() => {
        const profile = getProfileForMember(editingMember.id);
        const canGenerateLabel = canRegenerateLabel(editingMember.id);
        const canGenerateProfile = canRegenerateMusicTaste(editingMember.id);
        const canGenerateBoth = canGenerateLabel && canGenerateProfile;
        const hasLabel = !!profile?.label;
        const hasTaste = !!profile?.musicTasteDescription;
        const hasBoth = hasLabel && hasTaste;

        return (
          <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={handleCancelEdit}
          >
            <div
              className="bg-white rounded-lg shadow-xl max-w-md w-full p-4 sm:p-6 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg sm:text-xl font-bold">Manage Member</h3>
                <button
                  onClick={handleCancelEdit}
                  className="text-gray-500 hover:text-gray-700 text-2xl"
                >
                  ×
                </button>
              </div>

              {avatarsAvailable && (
                <AvatarEditor member={familyMembers.find((m) => m.id === editingMember.id) ?? editingMember} />
              )}

              <ThisIsMe member={editingMember} members={familyMembers} />

              {/* Rename Section */}
              <div className="mb-6">
                <label className="block text-sm font-semibold mb-2 text-gray-700">Rename Member</label>
                <input
                  type="text"
                  value={editingName}
                  maxLength={MAX_MATE_NAME_LENGTH}
                  onChange={(e) => setEditingName(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter') handleSaveEdit();
                    if (e.key === 'Escape') handleCancelEdit();
                  }}
                  className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-primary-500 focus:outline-none text-sm sm:text-base"
                  autoFocus
                />
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={handleSaveEdit}
                    className="flex-1 bg-green-500 text-white px-4 py-2 rounded-lg hover:bg-green-600 transition font-semibold text-sm"
                  >
                    Save Name
                  </button>
                  <button
                    onClick={handleCancelEdit}
                    className="flex-1 bg-gray-300 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-400 transition font-semibold text-sm"
                  >
                    Cancel
                  </button>
                </div>
              </div>

              {/* Current Profile Display */}
              {profile && (profile.label || profile.musicTasteDescription) && (
                <div className="mb-6 border-t pt-4">
                  <label className="block text-sm font-semibold mb-2 text-gray-700">Current Profile</label>
                  {profile.label && (
                    <div className="mb-2">
                      <span className="bg-gradient-to-r from-primary-400 to-secondary-400 text-white text-sm font-bold px-3 py-1 rounded-full">
                        {profile.label}
                      </span>
                    </div>
                  )}
                  {profile.musicTasteDescription && (
                    <p className="text-sm text-gray-700 leading-relaxed mt-2">
                      {profile.musicTasteDescription}
                    </p>
                  )}
                </div>
              )}

              {/* AI Profile Generation Section */}
              {hasFullTopTen(editingMember) && (
                <div className="border-t pt-4">
                  <label className="block text-sm font-semibold mb-3 text-gray-700">AI Profile Generation</label>
                  <div className="space-y-2">
                    {/* No nickname and no profile yet: one button makes both. Only once both exist can they be redone separately */}
                    {!isGeneratingProfiles && !hasLabel && !hasTaste && (
                      canGenerateBoth ? (
                        <button
                          onClick={handleGenerateBoth}
                          className="ai-generate-both w-full px-4 py-2 rounded-lg font-semibold text-sm transition bg-gradient-to-r from-blue-500 to-secondary-500 text-white hover:from-blue-600 hover:to-secondary-600"
                        >
                          <Icon name="sparkle" /> Generate nickname + profile
                        </button>
                      ) : (
                        <p className="text-xs text-gray-500 bg-gray-100 p-2 rounded">
                          <Icon name="sparkle" /> Cooldown active (24h since last generation)
                        </p>
                      )
                    )}

                    {/* Only one of the two exists (e.g. an older profile): offer the missing one */}
                    {!isGeneratingProfiles && hasLabel !== hasTaste && (
                      (hasLabel ? canGenerateProfile : canGenerateLabel) ? (
                        <button
                          onClick={hasLabel ? handleGenerateProfile : handleGenerateNickname}
                          className="w-full px-4 py-2 rounded-lg font-semibold text-sm transition bg-gradient-to-r from-purple-500 to-secondary-500 text-white hover:from-purple-600 hover:to-secondary-600"
                        >
                          <Icon name={hasLabel ? 'sparkle' : 'tag'} /> Generate {hasLabel ? 'Profile' : 'Nickname'}
                        </button>
                      ) : (
                        <p className="text-xs text-gray-500 bg-gray-100 p-2 rounded">
                          <Icon name={hasLabel ? 'sparkle' : 'tag'} /> {hasLabel ? 'Profile' : 'Nickname'} cooldown active (24h since last generation)
                        </p>
                      )
                    )}

                    {hasBoth && !isGeneratingProfiles && canGenerateLabel && (
                      <button
                        onClick={handleGenerateNickname}
                        className="w-full px-4 py-2 rounded-lg font-semibold text-sm transition bg-gradient-to-r from-blue-500 to-purple-500 text-white hover:from-blue-600 hover:to-purple-600"
                      >
                        <Icon name="tag" /> Regenerate Nickname
                      </button>
                    )}
                    {hasBoth && !canGenerateLabel && !isGeneratingProfiles && (
                      <p className="text-xs text-gray-500 bg-gray-100 p-2 rounded">
                        <Icon name="tag" /> Nickname cooldown active (24h since last generation)
                      </p>
                    )}

                    {hasBoth && !isGeneratingProfiles && canGenerateProfile && (
                      <button
                        onClick={handleGenerateProfile}
                        className="w-full px-4 py-2 rounded-lg font-semibold text-sm transition bg-gradient-to-r from-purple-500 to-secondary-500 text-white hover:from-purple-600 hover:to-secondary-600"
                      >
                        <Icon name="sparkle" /> Regenerate Profile
                      </button>
                    )}
                    {hasBoth && !canGenerateProfile && !isGeneratingProfiles && (
                      <p className="text-xs text-gray-500 bg-gray-100 p-2 rounded">
                        <Icon name="sparkle" /> Profile cooldown active (24h since last generation)
                      </p>
                    )}

                    {isGeneratingProfiles && (
                      <div className="text-center py-3">
                        <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-purple-500"></div>
                        <p className="text-sm text-gray-600 mt-2">Generating...</p>
                      </div>
                    )}

                    {hasBoth ? (
                      <p className="text-xs text-gray-500 mt-3">
                        <strong>Nickname:</strong> Makes a new label only<br />
                        <strong>Profile:</strong> Makes a new music taste write-up only
                      </p>
                    ) : (
                      <p className="text-xs text-gray-500 mt-3">
                        Makes a nickname and a music taste write-up from their picks. Once they have both, you can redo either one on its own.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {!hasFullTopTen(editingMember) && (
                <div className="border-t pt-4">
                  <p className="text-sm text-gray-500 italic text-center">
                    AI nicknames and profiles need all 10 picks. {editingMember.name} has {editingMember.votes.length}.
                  </p>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};

/** Adds a song to the top 10 (or takes it out). Only this button picks: tapping the row does nothing, so scrolling can't add songs by accident. */
const AddSongButton: React.FC<{
  added: boolean;
  full: boolean;
  songTitle: string;
  onClick: () => void;
}> = ({ added, full, songTitle, onClick }) => {
  const blocked = full && !added;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (!blocked) onClick();
      }}
      disabled={blocked}
      aria-pressed={added}
      aria-label={added ? `Take ${songTitle} out of the top 10` : `Add ${songTitle} to the top 10`}
      title={added ? 'In the top 10 (tap to take out)' : blocked ? 'Top 10 is full' : 'Add to the top 10'}
      className={`song-add-button${added ? ' is-added' : ''}`}
    >
      <Icon name={added ? 'check' : 'plus'} />
    </button>
  );
};

const WinnerPickButton: React.FC<{
  picked: boolean;
  disabled: boolean;
  dark?: boolean;
  /** Waiting on a winner tip: every crown stands out */
  prompt?: boolean;
  onClick: () => void;
}> = ({ picked, disabled, dark, prompt, onClick }) => {
  if (disabled && !picked) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onClick();
      }}
      disabled={disabled}
      aria-pressed={picked}
      title={picked ? 'Winner pick (tap to clear)' : `Pick to win #1 (+${WINNER_PICK_BONUS})`}
      aria-label={picked ? 'Winner pick (tap to clear)' : `Pick to win #1 (+${WINNER_PICK_BONUS})`}
      className={`winner-pick-button${prompt && !picked ? ' is-prompt' : ''} flex-shrink-0 rounded-full p-1 transition text-lg sm:text-xl ${
        picked
          ? 'text-yellow-500 bg-yellow-100'
          : dark
          ? 'text-gray-500 hover:text-yellow-400 opacity-70 hover:opacity-100'
          : 'text-gray-400 hover:text-yellow-500 opacity-60 hover:opacity-100'
      } ${disabled ? 'cursor-default' : ''}`}
    >
      <Icon name="crown" />
    </button>
  );
};

