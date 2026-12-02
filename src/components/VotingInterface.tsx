import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useCountdownSettings } from '../hooks/useCountdownSettings';
import { useApp } from '../context/AppContext';
import type { FamilyMember, Song } from '../types';
import { SongArtwork } from './SongArtwork';
import { useCountdown } from '../hooks/useCountdownSettings';
import { SongsReleaseCountdown } from './SongsReleaseCountdown';
import { Icon } from './icons/Icon';
import { AddSongModal } from './AddSongModal';
import { PartyManager } from './PartyManager';
import { MyLoginCard } from './MyLoginCard';
import { useAuth } from '../context/AuthContext';
import { MateAvatar } from './MateAvatar';
import { AvatarEditor } from './AvatarEditor';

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

/** Most mates one player login can add (the database enforces the same, supabase-add-players.sql) */
const MAX_MATES_PER_PLAYER = 10;

export const VotingInterface: React.FC = () => {
  const {
    songs,
    familyMembers,
    groups,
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
  const { isStaff, isAdmin, isPlayer, userId, displayName, username } = useAuth();
  const [newMemberName, setNewMemberName] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);
  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [addingSong, setAddingSong] = useState(false);
  // Phones show one panel at a time: the song finder or the mate's picks (desktop shows both)
  const [pickView, setPickView] = useState<'find' | 'picks'>('find');
  const [songSort, setSongSort] = useState<SongSort>(readSongSort);
  const changeSongSort = (sort: SongSort) => {
    setSongSort(sort);
    try { localStorage.setItem(SONG_SORT_KEY, sort); } catch { /* private mode: just don't remember */ }
  };
  const [expandedMember, setExpandedMember] = useState<string | null>(null);
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);
  const [editingName, setEditingName] = useState('');
  const [lockOverridden, setLockOverridden] = useState(false);
  // Regenerate AI profiles for the whole mates list
  const [regenProgress, setRegenProgress] = useState<string>('');
  const [regenNotice, setRegenNotice] = useState('');

  const countdown = useCountdown();
  const { countdownDate } = useCountdownSettings();
  // Mate just added, so it can be opened for picking once it arrives from the database
  const [pendingId, setPendingId] = useState<string | null>(null);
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
  const me = isPlayer ? familyMembers.find((m) => !!userId && m.userId === userId) : undefined;
  const atMateLimit = isPlayer && myMates.length >= MAX_MATES_PER_PLAYER;
  const matesWithPicks = myMates.filter((m) => m.votes.length > 0);
  const matesReadyForProfile = matesWithPicks.filter((m) => canRegenerateMateProfile(m.id));
  const matesOnCooldown = matesWithPicks.length - matesReadyForProfile.length;

  const handleRegenerateProfiles = async () => {
    setRegenNotice('');
    const result = await regenerateMateProfiles(
      matesReadyForProfile.map((m) => m.id),
      (done, total, name) => setRegenProgress(done < total ? `Making ${done + 1} of ${total} (${name})…` : '')
    );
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

  // Ref for scrolling to voting panel
  const votingPanelRef = useRef<HTMLDivElement>(null);

  const handleEditVotes = (member: FamilyMember) => {
    setSelectedMember(member);
    setPickView(member.votes.length >= 10 ? 'picks' : 'find');
    setExpandedMember(null); // Collapse any expanded accordion on mobile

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
    setAdding(true);
    setAddError('');
    try {
      const id = await addFamilyMember({ name: name.trim() }, { isMe, userId: userId ?? undefined });
      setPendingId(id);
      setNewMemberName('');
    } catch (err) {
      const message = (err as { message?: string })?.message ?? '';
      setAddError(/10 mates/.test(message)
        ? `You can add up to ${MAX_MATES_PER_PLAYER} mates.`
        : 'Could not add that mate. Please try again.');
    } finally {
      setAdding(false);
    }
  };

  const handleAddMember = () => addMate(newMemberName);

  // Open a newly added mate straight away, so the next step (picking songs) is right there.
  // Worked out during render (not in an effect) once the new row arrives from the database.
  if (pendingId) {
    const added = familyMembers.find((m) => m.id === pendingId);
    if (added) {
      setPendingId(null);
      setSelectedMember(added);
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
        if (updatedMember.votes.length === 10) setPickView('picks');
      }
    }
  };

  const handleWinnerPick = (songId: string) => {
    if (!selectedMember || votesLocked || !canEdit(selectedMember)) return;
    const winnerSongId = selectedMember.winnerSongId === songId ? undefined : songId;
    setWinnerPick(selectedMember.id, winnerSongId ?? null);
    setSelectedMember({ ...selectedMember, winnerSongId });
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
  // Anyone signed in can add a missing song; players only until the countdown starts (the database says the same)
  const canAddSongs = isStaff || (isPlayer && !countdownUnderway);

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-6">
      <div className="picks-intro">
        <h2 className="text-2xl sm:text-3xl font-black mb-1">Mates &amp; Picks</h2>
        <p className="picks-intro-text">
          {isPlayer
            ? 'Pick your 10 songs. You can add mates who don\'t have their own login and pick for them too.'
            : 'Add everyone who\'s playing, then pick 10 songs for each of them.'}
        </p>
        {!countdownUnderway && (
          <p className="picks-intro-note">
            Picks save as you go. Change them any time until the countdown starts
            {countdownDate ? `, ${countdownDate.toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}.
          </p>
        )}
        {!countdownUnderway && (() => {
          const hasMates = myMates.length > 0;
          const allDone = hasMates && myMates.every((m) => m.votes.length === 10);
          const stepState = (i: number) => {
            const done = [hasMates, allDone, hasMates && myMates.every((m) => !!m.winnerSongId)][i];
            const current = [!hasMates, hasMates && !allDone, allDone][i];
            return done ? 'is-done' : current ? 'is-current' : '';
          };
          const labels = [isPlayer ? 'Add you and your mates' : 'Add mates', 'Pick 10 songs each', winnerPickAvailable ? 'Tip the #1 (optional)' : "You're done"];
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
        <h3 className="picks-section-title"><span className="picks-section-title-number">1</span> {isPlayer ? 'You and your mates' : 'Who\'s playing?'}</h3>
        <p className="picks-section-hint">
          {isPlayer
            ? atMateLimit
              ? `That's the most one login can add (${MAX_MATES_PER_PLAYER}). Tap a name to pick their songs.`
              : 'Add mates who don\'t have their own login. Tap a name to pick their songs. You can only change the mates you added.'
            : myMates.length === 0
              ? 'Start with your own name, then add your mates one at a time.'
              : 'Add anyone else who\'s playing. Tap a name to pick their songs.'}
        </p>
        {isPlayer && !me && !countdownUnderway && (
          <button
            type="button"
            className="picks-add-me mb-3 w-full bg-primary-500 text-white px-4 py-3 rounded-lg hover:bg-primary-600 transition font-bold text-sm sm:text-base disabled:opacity-60"
            disabled={adding || atMateLimit}
            onClick={() => addMate(displayName || username || 'Me', true)}
          >
            <Icon name="add" /> Add yourself ({displayName || username})
          </button>
        )}
        {!atMateLimit && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); handleAddMember(); }}>
          <input
            type="text"
            placeholder={!isPlayer && myMates.length === 0 ? 'Your name' : "A mate's name"}
            aria-label="Name"
            className="flex-1 min-w-0 p-2 sm:p-3 border-2 border-gray-300 rounded-lg focus:border-primary-500 focus:outline-none text-sm sm:text-base"
            value={newMemberName}
            onChange={(e) => setNewMemberName(e.target.value)}
          />
          <button
            type="submit"
            disabled={adding}
            className="bg-primary-500 text-white px-4 sm:px-6 py-2 rounded-lg hover:bg-primary-600 transition font-bold text-sm sm:text-base whitespace-nowrap disabled:opacity-60"
          >
            <Icon name="add" /> Add
          </button>
        </form>}
        {addError && <p className="picks-add-error mt-2 text-sm text-red-600" role="alert">{addError}</p>}
        {myMates.length > 0 && (
          <ul className="picks-mate-list">
            {myMates.map((member) => {
              const count = member.votes.length;
              const done = count === 10;
              return (
                <li key={member.id} className={`picks-mate ${selectedMember?.id === member.id ? 'is-selected' : ''}`}>
                  <button type="button" className="picks-mate-main" onClick={() => handleEditVotes(member)}>
                    <MateAvatar member={member} className="picks-mate-avatar" />
                    <span className="picks-mate-name">
                      {member.name}
                      {isPlayer && member.userId === userId && <span className="picks-mate-you">You</span>}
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
                </li>
              );
            })}
          </ul>
        )}
        {matesWithPicks.length > 0 && (
          <div className="picks-regen">
            <button
              type="button"
              className="picks-regen-button"
              onClick={handleRegenerateProfiles}
              disabled={isGeneratingProfiles || matesReadyForProfile.length === 0}
            >
              <Icon name="sparkle" />{' '}
              {regenProgress
                ? regenProgress
                : matesReadyForProfile.length === matesWithPicks.length
                  ? `Regenerate AI profiles${matesWithPicks.length > 1 ? ` (${matesWithPicks.length})` : ''}`
                  : `Regenerate AI profiles (${matesReadyForProfile.length} of ${matesWithPicks.length})`}
            </button>
            <p className="picks-regen-hint">
              {matesReadyForProfile.length === 0
                ? `Every profile here was made in the last 24 hours, so it's a wait until tomorrow.${isAdmin ? ' You can clear the wait in Settings → AI Prompts.' : ' Only the Admin can clear the wait.'}`
                : matesOnCooldown > 0
                  ? `New nickname and profile for the mates who are ready. ${matesOnCooldown} made in the last 24 hours ${matesOnCooldown === 1 ? 'is' : 'are'} skipped.`
                  : `New nickname and profile for ${matesWithPicks.length === 1 ? 'this mate' : 'every mate here with picks'}. Each can be redone once a day.`}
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
      {selectedMember && (
        <div ref={votingPanelRef} className="picks-board bg-white rounded-lg shadow-md p-4 sm:p-6 mb-4 sm:mb-6 scroll-mt-4">
            <div className="picks-panel-header">
              <h3 className="picks-section-title mb-0"><span className="picks-section-title-number">2</span> Picks for {selectedMember.name}</h3>
              <div className="picks-progress">
                <div className="picks-progress-text">
                  <span>{selectedMember.votes.length} of 10 picked</span>
                  {!votesLocked && <span className="picks-saved"><Icon name="check" /> Saved</span>}
                </div>
                <div className="picks-progress-bar"><div className="picks-progress-fill" style={{ width: `${selectedMember.votes.length * 10}%` }} /></div>
              </div>
            </div>
            {!canEdit(selectedMember) && (
              <p className="picks-tip mb-0"><Icon name="lock" /> {selectedMember.name} belongs to someone else's login, so you can look but not change.</p>
            )}
            {!votesLocked && canEdit(selectedMember) && (
              <p className="picks-tip mb-0">
                <Icon name="plus" /> adds a song, <Icon name="check" /> takes it out
                {winnerPickAvailable && <>, <Icon name="crown" /> tips the #1 for +50</>}. Order doesn't matter.
              </p>
            )}

            {/* Phones: one panel at a time */}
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
                {selectedMember.name}'s picks
                <span key={selectedMember.votes.length} className={`picks-tab-count${selectedMember.votes.length === 10 ? ' is-full' : ''}`}>
                  {selectedMember.votes.length}/10
                </span>
              </button>
            </div>

          <div className="picks-panels">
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
                        picked={selectedMember.winnerSongId === song.id}
                        disabled={votesLocked}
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
                          picked={selectedMember.winnerSongId === vote.songId}
                          disabled={votesLocked}
                          onClick={() => handleWinnerPick(vote.songId)}
                        />
                      )}
                      {!votesLocked && (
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
            {winnerPickAvailable && (
              <div className="winner-pick-slot mt-4 sm:mt-6 pt-4 border-t border-gray-700">
                <h4 className="text-sm sm:text-base font-semibold text-white mb-1">
                  <Icon name="crown" /> Winner pick <span className="text-yellow-400">+50</span>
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
                      {!votesLocked && (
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
            {selectedMember.votes.length === 10 && !votesLocked && (() => {
              const next = myMates.find((m) => m.id !== selectedMember.id && m.votes.length < 10);
              return (
                <div className="picks-complete">
                  <p className="picks-complete-title"><Icon name="success" /> {selectedMember.name}'s all set</p>
                  <p className="picks-complete-text">
                    {winnerPickAvailable && !selectedMember.winnerSongId ? 'Last thing (optional): tip a winner with the crown. ' : ''}
                    {next ? `${next.name} still needs picks.` : 'Add another mate, or you\'re done.'}
                  </p>
                  <div className="picks-complete-actions">
                    {next && (
                      <button type="button" className="picks-complete-button" onClick={() => handleEditVotes(next)}>
                        Pick for {next.name} <Icon name="arrow-right" />
                      </button>
                    )}
                    {!atMateLimit && (
                      <button type="button" className="picks-complete-secondary" onClick={() => { setSelectedMember(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                        Add another mate
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
          </div>
        </div>
      )}

      {/* Parties: only worth it with more than two mates (kept if some already exist, so they can be edited or deleted) */}
      {/* Admin/Host can set parties up empty, before anyone's in; players see them once there are 3+ mates */}
      {(isStaff || familyMembers.length > 2 || groups.length > 0) && <PartyManager />}

      {/* All Mates' Votes */}
      {familyMembers.length > 0 && (
        <div className="mb-4 sm:mb-6">
          <h3 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4 text-gray-800">Everyone's Picks</h3>

          {/* Mobile Accordion View */}
          <div className="md:hidden space-y-2">
            {familyMembers.map((member) => (
              <div
                key={member.id}
                className="bg-white rounded-xl shadow-lg border-2 border-primary-200 overflow-hidden"
              >
                <button
                  onClick={() => setExpandedMember(expandedMember === member.id ? null : member.id)}
                  className="w-full flex items-center justify-between p-4 text-left hover:bg-gray-50 transition"
                >
                  <h4 className="text-lg font-bold text-gray-800 flex items-center gap-2"><MateAvatar member={member} size="2rem" />{member.name}</h4>
                  <div className="flex items-center gap-2">
                    <span className="bg-primary-500 text-white px-2.5 py-0.5 rounded-full font-bold text-xs">
                      {member.votes.length}/10
                    </span>
                    <span className="text-gray-500 text-xl">
                      {expandedMember === member.id ? '−' : '+'}
                    </span>
                  </div>
                </button>
                {expandedMember === member.id && (
                  <div className="p-4 pt-0 border-t border-gray-100">
                    {member.votes.length === 0 ? (
                      <p className="text-gray-500 text-center py-4 text-sm">No picks yet</p>
                    ) : (
                      <div className="space-y-1.5 mb-3">
                        {member.votes.map((vote) => {
                          const song = songs.find((s) => s.id === vote.songId);
                          if (!song) return null;
                          return (
                            <div
                              key={vote.songId}
                              className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg"
                            >
                              <SongArtwork song={song} className="w-10 h-10 rounded" />
                              <div className="flex-1 min-w-0">
                                <div className="font-semibold text-xs truncate">{song.title}</div>
                                <div className="text-[10px] text-gray-600 flex items-center gap-1">
                                  <span className="truncate">{song.artist}</span>
                                  {song.isAustralian && (
                                    <span className="bg-primary-500 text-white text-[10px] font-bold px-1 py-0.5 rounded flex-shrink-0">
                                      AUS
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {winnerPickAvailable && <WinnerPickSummary song={winnerPickSong(member)} />}
                    {canEdit(member) && (
                      <button
                        onClick={() => handleEditVotes(member)}
                        className="w-full bg-primary-500 text-white px-4 py-2 rounded-lg hover:bg-primary-600 transition font-semibold text-sm"
                      >
                        Edit picks
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Desktop Grid View */}
          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {familyMembers.map((member) => (
              <div
                key={member.id}
                className="bg-white rounded-xl shadow-lg p-4 sm:p-6 border-2 border-primary-200"
              >
                <div className="flex items-center justify-between mb-3 sm:mb-4">
                  <h4 className="text-lg sm:text-xl font-bold text-gray-800 flex items-center gap-2 min-w-0"><MateAvatar member={member} size="2.5rem" /><span className="truncate">{member.name}</span></h4>
                  <span className="bg-primary-500 text-white px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full font-bold text-xs sm:text-sm">
                    {member.votes.length}/10
                  </span>
                </div>
                {member.votes.length === 0 ? (
                  <p className="text-gray-500 text-center py-6 sm:py-8 text-sm">No picks yet</p>
                ) : (
                  <div className="space-y-1.5 sm:space-y-2">
                    {member.votes.map((vote) => {
                      const song = songs.find((s) => s.id === vote.songId);
                      if (!song) return null;
                      return (
                        <div
                          key={vote.songId}
                          className="flex items-center gap-2 sm:gap-3 p-2 sm:p-3 bg-gray-50 rounded-lg"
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
                        </div>
                      );
                    })}
                  </div>
                )}
                {winnerPickAvailable && <WinnerPickSummary song={winnerPickSong(member)} />}
                {canEdit(member) && (
                  <button
                    onClick={() => handleEditVotes(member)}
                    className="w-full mt-3 sm:mt-4 bg-primary-500 text-white px-4 py-2 rounded-lg hover:bg-primary-600 transition font-semibold text-sm sm:text-base"
                  >
                    Edit picks
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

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

              {/* Rename Section */}
              <div className="mb-6">
                <label className="block text-sm font-semibold mb-2 text-gray-700">Rename Member</label>
                <input
                  type="text"
                  value={editingName}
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
              {editingMember.votes.length > 0 && (
                <div className="border-t pt-4">
                  <label className="block text-sm font-semibold mb-3 text-gray-700">AI Profile Generation</label>
                  <div className="space-y-2">
                    {!isGeneratingProfiles && canGenerateLabel && (
                      <button
                        onClick={handleGenerateNickname}
                        className="w-full px-4 py-2 rounded-lg font-semibold text-sm transition bg-gradient-to-r from-blue-500 to-purple-500 text-white hover:from-blue-600 hover:to-purple-600"
                      >
                        <Icon name="tag" /> Re/generate Nickname
                      </button>
                    )}
                    {!canGenerateLabel && !isGeneratingProfiles && (
                      <p className="text-xs text-gray-500 bg-gray-100 p-2 rounded">
                        <Icon name="tag" /> Nickname cooldown active (24h since last generation)
                      </p>
                    )}

                    {!isGeneratingProfiles && canGenerateProfile && (
                      <button
                        onClick={handleGenerateProfile}
                        className="w-full px-4 py-2 rounded-lg font-semibold text-sm transition bg-gradient-to-r from-purple-500 to-secondary-500 text-white hover:from-purple-600 hover:to-secondary-600"
                      >
                        <Icon name="sparkle" /> Re/generate Profile
                      </button>
                    )}
                    {!canGenerateProfile && !isGeneratingProfiles && (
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

                    <p className="text-xs text-gray-500 mt-3">
                      <strong>Nickname:</strong> Generates label only<br />
                      <strong>Profile:</strong> Generates music taste description only
                    </p>
                  </div>
                </div>
              )}

              {editingMember.votes.length === 0 && (
                <div className="border-t pt-4">
                  <p className="text-sm text-gray-500 italic text-center">
                    Add some votes to enable AI profile generation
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
  onClick: () => void;
}> = ({ picked, disabled, dark, onClick }) => {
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
      title={picked ? 'Winner pick (tap to clear)' : 'Pick to win #1 (+50)'}
      className={`winner-pick-button flex-shrink-0 rounded-full p-1 transition text-lg sm:text-xl ${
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

const WinnerPickSummary: React.FC<{ song?: Song }> = ({ song }) => (
  <div className="winner-pick-summary mt-3 flex items-center gap-1.5 text-xs sm:text-sm text-gray-700 bg-yellow-50 border border-yellow-200 rounded-lg px-2 py-1.5">
    <Icon name="crown" />
    <span className="font-semibold flex-shrink-0">Winner pick:</span>
    <span className="truncate">{song ? `${song.title} · ${song.artist}` : 'none yet'}</span>
  </div>
);
