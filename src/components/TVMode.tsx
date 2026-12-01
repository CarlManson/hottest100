import React, { useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { getLeaderboard } from '../utils/scoring';
import { Podium } from './Podium';
import { getPodiumQuip } from '../data/podiumQuips';
import { CountdownQuip } from './CountdownQuip';
import { CurrentSongCard } from './CurrentSongCard';
import { useCountdown } from '../hooks/useCountdownSettings';
import { brand } from '../config/brand';
import { useGroupView } from '../hooks/useGroupView';
import { useTvRehearsal } from '../hooks/useTvRehearsal';
import { useNewArrivals } from '../hooks/useNewArrivals';
import { useScoreBumps } from '../hooks/useScoreBumps';
import { getHeatStage, getTvIntensity } from '../utils/heat';
import { TvAtmosphere, TvBubbles, RehearsalControls } from './TvEffects';
import { Icon } from './icons/Icon';
import { WinnerPickBadge } from './WinnerPick';
import { WINNER_PICK_BONUS } from '../utils/scoring';
import { getTippedSongs, getWinnerPickers, joinNames } from '../utils/winnerPick';
import { TvScreenControls } from './TvScreenControls';
import { useWakeLock } from '../hooks/useWakeLock';
import { isCastReceiver } from '../utils/cast';
import { groupSlug } from '../utils/groups';
import { pickersBySong } from '../utils/pickers';
import { PickerChips } from './PickerChips';
import { useFitToBox } from '../hooks/useFitToBox';

// TV Mode - Simplified view for large screens
export const TVMode: React.FC = () => {
  const live = useApp();
  const { getProfileForMember } = live;
  const rehearsal = useTvRehearsal(live.songs);
  const { songs, countdownResults, hottest200Results } = rehearsal.active ? rehearsal.data : live;
  const countdown = useCountdown();
  // Shrinks the song + standings column if it would run past the bottom of the TV
  const leftFitRef = useFitToBox<HTMLDivElement>();
  const preCountdownFitRef = useFitToBox<HTMLDivElement>();

  // Add data-display-mode attribute to body when TV mode is active
  useEffect(() => {
    document.body.setAttribute('data-display-mode', 'tv');
    // The page's root font size scales with the screen in TV mode (see _tv.scss)
    document.documentElement.classList.add('tv-display');

    return () => {
      document.body.removeAttribute('data-display-mode');
      document.documentElement.classList.remove('tv-display');
    };
  }, []);

  const { visibleMembers, selectedGroup } = useGroupView();
  const membersWithPicks = visibleMembers.filter((m) => m.votes.length > 0 || !!m.winnerSongId);
  const pickers = useMemo(() => pickersBySong(visibleMembers), [visibleMembers]);

  // On a Chromecast the page is the TV itself: no on-screen controls, nothing to keep awake
  const onCastReceiver = useMemo(() => isCastReceiver(), []);
  useWakeLock(!onCastReceiver);
  const screenControls = onCastReceiver ? null : (
    <TvScreenControls groupKey={selectedGroup ? groupSlug(selectedGroup.name) : null} raised={rehearsal.active} />
  );
  const leaderboard = getLeaderboard(visibleMembers, countdownResults, hottest200Results);
  const totalResults = countdownResults.length + hottest200Results.length;
  const { bumps, bumpId } = useScoreBumps(leaderboard);

  // The lowest position revealed so far in the active broadcast drives TV intensity
  const activeResults = hottest200Results.length > 0 ? hottest200Results : countdownResults;
  const currentPosition = activeResults.length > 0 ? Math.min(...activeResults.map(r => r.position)) : null;
  const heatStage = getHeatStage(currentPosition);
  const revealKey = activeResults.find(r => r.position === currentPosition)?.songId ?? null;

  useEffect(() => {
    const body = document.body;
    body.dataset.tvStage = heatStage;
    body.style.setProperty('--tv-intensity', String(getTvIntensity(currentPosition)));
    if (rehearsal.active) {
      if (currentPosition != null) body.style.setProperty('--current-song', String(currentPosition));
      else body.style.removeProperty('--current-song');
    }
  }, [heatStage, currentPosition, rehearsal.active]);

  useEffect(() => () => {
    delete document.body.dataset.tvStage;
    document.body.style.removeProperty('--tv-intensity');
  }, []);

  // Pre-countdown mode: countdown enabled, not started, no results
  // The songs.length check is now handled by CSS :has() to avoid React state blink issues
  const isPreCountdownModeBase = !rehearsal.active && countdown.isEnabled && !countdown.isStarted && totalResults === 0;

  // Calculate ranks with tie handling
  const getRank = useMemo(() => {
    const rankMap = new Map<string, number>();
    let currentRank = 1;

    for (let i = 0; i < leaderboard.length; i++) {
      const entry = leaderboard[i];
      if (i === 0) {
        rankMap.set(entry.member.id, currentRank);
      } else {
        const prevEntry = leaderboard[i - 1];
        if (entry.score === prevEntry.score) {
          rankMap.set(entry.member.id, rankMap.get(prevEntry.member.id)!);
        } else {
          currentRank = i + 1;
          rankMap.set(entry.member.id, currentRank);
        }
      }
    }

    return (memberId: string) => rankMap.get(memberId) || 0;
  }, [leaderboard]);

  // Get the #1 song if available
  const numberOneSong = countdownResults.find(r => r.position === 1);
  const numberOneSongData = numberOneSong ? songs.find(s => s.id === numberOneSong.songId) : null;

  // Determine which countdown to feature
  const hasHottest200Started = hottest200Results.length > 0;

  // Winner pick bonus: a callout when one goes out before #1, who called it after
  const tippedSongs = useMemo(
    () => getTippedSongs(visibleMembers, songs, countdownResults, hottest200Results),
    [visibleMembers, songs, countdownResults, hottest200Results]
  );
  const anyWinnerPicks = tippedSongs.length > 0;
  const winnerPickers = getWinnerPickers(visibleMembers, countdownResults);
  const justKnockedOut = !numberOneSong && revealKey
    ? tippedSongs.find(t => t.song.id === revealKey && t.status === 'out')
    : undefined;

  // Get current highest song from active countdown
  let currentHighestResult;
  if (hasHottest200Started) {
    currentHighestResult = [...hottest200Results].sort((a, b) => a.position - b.position)[0];
  } else {
    if (!numberOneSong) {
      currentHighestResult = [...countdownResults].sort((a, b) => a.position - b.position)[0];
    }
  }
  const currentHighestSong = currentHighestResult ? songs.find(s => s.id === currentHighestResult.songId) : null;

  // For countdown progress widget
  const displayResults = hasHottest200Started ? hottest200Results : countdownResults;
  const recentResults = [...displayResults].sort((a, b) => a.position - b.position);
  const isNewArrival = useNewArrivals(recentResults);

  // Get stored quip for most recent countdown entry (song commentary)
  const countdownQuip = useMemo(() => {
    if (recentResults.length === 0) return '';
    return recentResults[0].quip || '';
  }, [recentResults]);

  // Calculate podium quip
  const podiumQuip = useMemo(() => {
    if (leaderboard.length === 0) return '';

    const hasPosition101 = hottest200Results.some(r => r.position === 101);

    if (hottest200Results.length > 0 && !hasPosition101) {
      return '';
    }

    let currentPosition: number;

    if (hasPosition101) {
      currentPosition = 101;
    } else if (countdownResults.length > 0) {
      const sortedByPosition = [...countdownResults].sort((a, b) => a.position - b.position);
      currentPosition = sortedByPosition[0].position;
    } else {
      return '';
    }

    const allZero = leaderboard.every(entry => entry.score === 0);
    if (allZero) {
      return getPodiumQuip(currentPosition, '', '', 0);
    }

    const peopleWithPoints = leaderboard.filter(entry => entry.score > 0);
    if (peopleWithPoints.length === 1) {
      const leader = peopleWithPoints[0].member.name;
      return getPodiumQuip(currentPosition, leader, '', 0, undefined, true);
    }

    const firstPlaceScore = leaderboard[0].score;
    const tiedForFirst = leaderboard.filter(entry => entry.score === firstPlaceScore);

    if (tiedForFirst.length >= 3) {
      const tiedNames = tiedForFirst.slice(0, 3).map(entry => entry.member.name);
      return getPodiumQuip(currentPosition, '', '', 0, tiedNames);
    } else if (tiedForFirst.length === 2) {
      const tiedNames = tiedForFirst.map(entry => entry.member.name);
      return getPodiumQuip(currentPosition, '', '', 0, tiedNames);
    }

    const leader = leaderboard[0].member.name;
    const loser = leaderboard[leaderboard.length - 1].member.name;
    const margin = leaderboard.length > 1 ? leaderboard[0].score - leaderboard[1].score : leaderboard[0].score;
    return getPodiumQuip(currentPosition, leader, loser, margin);
  }, [countdownResults, hottest200Results, leaderboard]);

  // Pre-countdown mode layout - visibility controlled by CSS :has() based on songs marker
  if (isPreCountdownModeBase) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
        {!onCastReceiver && <a href="#home" className="home-link"><Icon name="arrow-left" /> Back to Home</a>}
        {screenControls}
        <TvBubbles />

        {/* Hidden marker element for CSS :has() detection */}
        {songs.length > 0 && <span data-has-songs hidden />}

        <div className="tv-pre-countdown min-h-screen flex flex-col items-center justify-center p-8" id="tv-mode-container">
          <div ref={preCountdownFitRef} className="tv-fit pre-countdown-content text-center max-w-4xl mx-auto">
            {/* Logo */}
            <img src={brand.images.logo} alt={`${brand.appName} logo`} className="pre-countdown-logo mx-auto mb-8" />

            {/* Countdown Timer */}
            <div className="countdown mb-12">
              <h3>Countdown Starts In</h3>
              <div className="countdown-timer">
                <div className="countdown-ticker">
                  <div className="big-number">{String(countdown.days).padStart(2, '0')}</div>
                  <div className="small-text">Days</div>
                </div>
                <div className="countdown-ticker">
                  <div className="big-number">{String(countdown.hours).padStart(2, '0')}</div>
                  <div className="small-text">Hours</div>
                </div>
                <div className="countdown-ticker">
                  <div className="big-number">{String(countdown.minutes).padStart(2, '0')}</div>
                  <div className="small-text">Minutes</div>
                </div>
                <div className="countdown-ticker">
                  <div className="big-number">{String(countdown.seconds).padStart(2, '0')}</div>
                  <div className="small-text">Seconds</div>
                </div>
              </div>
            </div>

            {/* Participants List */}
            {/* Only mates who've picked something, and only once there are songs to pick from */}
            {songs.length > 0 && membersWithPicks.length > 0 && (
              <div className="participants-section">
                <h3 className="text-2xl font-bold text-white mb-6 drop-shadow-lg">
                  Predictions Submitted
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {membersWithPicks.map((member) => {
                    const profile = getProfileForMember(member.id);
                    return (
                      <div
                        key={member.id}
                        className="participant-card bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20"
                      >
                        <div className="text-white font-bold text-lg">{member.name}</div>
                        {profile?.label && (
                          <div className="text-white/70 text-sm mt-1">{profile.label}</div>
                        )}
                        <div className="text-white/60 text-xs mt-2">
                          {member.votes.length}/10 picks
                        </div>
                        {member.votes.length === 10 && (
                          <div className="text-green-400 text-sm mt-1"><Icon name="check" /> Ready</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
      {screenControls}

      <TvAtmosphere stage={heatStage} revealKey={revealKey} />
      {rehearsal.active && (
        <RehearsalControls
          step={rehearsal.step}
          totalSteps={rehearsal.totalSteps}
          setStep={rehearsal.setStep}
          playing={rehearsal.playing}
          setPlaying={rehearsal.setPlaying}
          speedMs={rehearsal.speedMs}
          setSpeedMs={rehearsal.setSpeedMs}
          currentPosition={currentPosition}
          stage={heatStage}
        />
      )}

      {/* Main Layout: Banner (1/3) | Content (2/3) */}
      <div className="flex flex-col lg:flex-row min-h-screen" id="tv-mode-container">
        {/* Blue Banner - Vertical, 1/3 width */}
        <div
          className="relative w-full lg:w-1/3 left-column"
        >
          <div ref={leftFitRef} className="tv-fit relative flex flex-col p-6 sm:p-8 lg:p-0">
           
            {/* Current Song Card - Large Display */}
            {(numberOneSong && numberOneSongData && !hasHottest200Started) || (currentHighestResult && currentHighestSong) ? (
              <div>
                {numberOneSong && numberOneSongData && !hasHottest200Started ? (
                  <CurrentSongCard
                    key={numberOneSongData.id}
                    song={numberOneSongData}
                    position={1}
                    isNumberOne
                    pickedBy={pickers.get(numberOneSongData.id)}
                    variant="tv"
                    size="lg"
                    id="song"
                    cardClassName={`song-rank-${numberOneSong.position} song-reveal`}
                  />
                ) : currentHighestResult && currentHighestSong ? (
                  <CurrentSongCard
                    key={currentHighestSong.id}
                    song={currentHighestSong}
                    position={currentHighestResult.position}
                    pickedBy={pickers.get(currentHighestSong.id)}
                    variant="tv"
                    size="lg"
                    id="song"
                    cardClassName={`song-rank-${currentHighestResult.position} song-reveal`}
                  />
                ) : null}

                {/* Winner pick result, once #1 is in */}
                {numberOneSong && !hasHottest200Started && anyWinnerPicks && (
                  <div className="tv-winner-callout song-reveal mt-4 rounded-xl bg-yellow-400 text-gray-900 p-4 text-center shadow-lg">
                    <div className="text-3xl font-black"><Icon name="crown" /> {winnerPickers.length > 0 ? 'Called it!' : 'Nobody called it!'}</div>
                    <div className="text-xl font-semibold mt-1">
                      {winnerPickers.length > 0
                        ? `${joinNames(winnerPickers)} ${winnerPickers.length === 1 ? 'picks' : 'pick'} up +${WINNER_PICK_BONUS} bonus points`
                        : `Not one winner pick landed. The ${WINNER_PICK_BONUS} bonus points stay in the bank.`}
                    </div>
                  </div>
                )}

                {/* Song Commentary Quip */}
                {countdownQuip && (
                  <div className="mt-4">
                    <CountdownQuip quip={countdownQuip} />
                  </div>
                )}
              </div>
            ) : (
              <div className="flex justify-center lg:justify-start">
                <div className="text-white text-center lg:text-left">
                  <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black mb-4 drop-shadow-lg">
                    {hasHottest200Started ? 'Triple J Hottest 200' : 'Triple J Hottest 100'}
                  </h1>
                  <p className="text-xl sm:text-2xl font-semibold drop-shadow-md">
                    {totalResults === 0 ? 'Get ready!' : `${totalResults} songs revealed`}
                  </p>
                </div>
              </div>
            )}

            {/* Current Standings (Podium) */}
            {leaderboard.length > 0 && (
              <div>
                {!numberOneSong && (
                  <h3 className="text-center text-blue-300 font-bold text-3xl sm:text-4xl mb-4 drop-shadow-lg">
                    {hottest200Results.length === 100 ? "Winners!" : "Current Standings"}
                  </h3>
                )}
                <Podium
                  entries={leaderboard}
                  isComplete={hottest200Results.length === 100}
                />
                {podiumQuip && (
                  <div className="commentary-quip commentary-quip--animated">
                    <div className="commentary-quip__tail"></div>
                    <div className="commentary-quip__bubble">
                      <div className="commentary-quip__content">
                        "{podiumQuip}"
                      </div>
                    </div>
                  </div>
                )}

                {/* A winner pick going out gets a one-line callout; the full list stays on Home */}
                {!numberOneSong && !hasHottest200Started && justKnockedOut && (
                  <div key={justKnockedOut.song.id} className="tv-tipped-knockout song-reveal mt-4 rounded-xl bg-black/30 px-4 py-3 text-base font-semibold text-yellow-300">
                    <Icon name="crown" /> That was {joinNames(justKnockedOut.names)}'s winner pick. Out at #{justKnockedOut.position}.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Countdown Progress and Full Leaderboard - 2/3 width */}
        <div className="right-column w-full lg:w-2/3 p-6 sm:p-8">
            

            {/* Countdown Progress */}
            <div className="countdown-progress-wrapper rounded-xl shadow-lg p-6">
            <div className="header-group mb-4">
              <a href="#home"><img src={brand.images.logo} alt={`${brand.appName} logo`} className="logo" /></a>

              <div className="">
                <div className="flex justify-between text-sm mb-1">
                  <span className="font-semibold text-accent-light">
                    {hasHottest200Started ? 'Overall Progress' : 'Hottest 100 Progress'}
                  </span>
                  <span className="text-gray-400">
                    {hasHottest200Started
                      ? `${totalResults}/200 songs`
                      : `${countdownResults.length}/100 songs`
                    }
                  </span>
                </div>
                <div className="progress-bar w-full bg-transparent rounded-full h-3">
                  <div
                    className="progress-bar-marker h-3 rounded-full transition-all"
                    style={{
                      width: hasHottest200Started
                        ? `${(totalResults / 200) * 100}%`
                        : `${(countdownResults.length / 100) * 100}%`
                    }}
                  />
                </div>
              </div>
            </div>

            {recentResults.length > 0 && (
              <div>
                {/* <div className="text-sm font-semibold text-gray-700 mb-2">
                  Latest Entries
                </div> */}
                <div className="list-table space-y-2">
                  {recentResults.map((result) => {
                    const song = songs.find(s => s.id === result.songId);
                    if (!song) return null;

                    return (
                      <div
                        key={result.songId}
                        className={`list-item-song flex items-center gap-3 p-3 bg-gray-50 rounded-lg ${isNewArrival(result) ? 'song-arrival' : ''}`}
                        style={{ '--current-song': result.position } as React.CSSProperties}
                      >
                        {song.thumbnail && (
                          <img
                            src={song.thumbnail}
                            alt=""
                            className="song-thumbnail w-12 h-12 rounded object-cover flex-shrink-0"
                          />
                        )}
                        <div className="flex-1 min-w-0 song-info">
                          <div className="font-semibold truncate song-title">{song.title}</div>
                          <div className="text-gray-600 flex items-center gap-2 song-artist">
                            <span className="truncate">{song.artist}</span>
                            {song.isAustralian && (
                              <span className="aus-badge">
                                AUS
                              </span>
                            )}
                          </div>
                          <PickerChips pickers={pickers.get(song.id)} max={Infinity} className="mt-1" />
                        </div>
                        <div className="font-bold flex-shrink-0 position">
                          #{result.position}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            </div>

            {/* Full Leaderboard */}
            <div className="leaderboard-wrapper rounded-xl shadow-lg p-6">
            <h3 className="text-2xl font-bold mb-4 text-white">
              {selectedGroup ? <>{selectedGroup.emoji && <span className="mr-2">{selectedGroup.emoji}</span>}{selectedGroup.name}</> : 'Full Leaderboard'}
            </h3>
            <div>
              <div className={`leaderboard list-table space-y-2 ${leaderboard.length > 8 ? 'is-crowded' : ''}`}>
                {leaderboard.map((entry) => {
                  const matchCount = entry.member.votes.filter(vote =>
                    [...countdownResults, ...hottest200Results].some(r => r.songId === vote.songId)
                  ).length;

                  return (
                    <div
                      key={entry.member.id}
                      className={`member relative flex items-center gap-4 p-4 rounded-lg transition ${bumps.has(entry.member.id) ? 'score-bump' : ''} ${
                        getRank(entry.member.id) <= 3 && entry.score > 0
                          ? 'bg-gradient-to-r from-yellow-50 to-primary-50 border-2 border-yellow-300'
                          : 'bg-gray-50'
                      }`}
                    >
                      <div className={`flex items-center justify-center w-12 h-12 rounded-full font-bold text-xl ${
                        entry.score === 0 ? 'bg-gray-200 text-gray-400' :
                        getRank(entry.member.id) === 1 ? 'bg-yellow-500 text-white' :
                        getRank(entry.member.id) === 2 ? 'bg-gray-400 text-white' :
                        getRank(entry.member.id) === 3 ? 'bg-amber-600 text-white' :
                        'bg-gray-300 text-gray-700'
                      }`}>
                        {entry.score === 0 ? '-' : getRank(entry.member.id)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="member-details flex items-center gap-2 flex-wrap">
                          <div className="member-name">{entry.member.name}</div>
                          <div className="picks">
                          {matchCount} of {entry.member.votes.length} pick{matchCount !== 1 ? 's' : ''}
                        </div>
                        </div>
                        <WinnerPickBadge
                          member={entry.member}
                          songs={songs}
                          countdownResults={countdownResults}
                          hottest200Results={hottest200Results}
                          className="mt-1 text-sm"
                        />
                        
        
                      </div>
                      <div className="text-right">
                        <div className="text-3xl font-black text-blue-600">
                          {entry.score}
                        </div>
                        {bumps.has(entry.member.id) && (
                          <div key={bumpId} className="score-delta">+{bumps.get(entry.member.id)}</div>
                        )}
                        
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
