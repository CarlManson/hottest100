import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { getLeaderboard } from '../utils/scoring';
import { calculateAwards } from '../utils/awards';
import type { MemberProfile } from '../types';
import { CountdownQuip } from './CountdownQuip';
import { Podium } from './Podium';
import { getPodiumQuip } from '../data/podiumQuips';
import { DetailedBreakdownTable } from './DetailedBreakdownTable';
import { CurrentSongCard } from './CurrentSongCard';
import { useCountdown } from '../hooks/useCountdownSettings';
import { CountdownProgressWidget } from './CountdownProgressWidget';
import { MostPickedSongs } from './MostPickedSongs';
import { TippedToWin } from './WinnerPick';
import { HomeLeaderboard } from './HomeLeaderboard';
import { ProfileModal } from './ProfileModal';
import { MyStanding } from './MyStanding';
import { useMyMate } from '../hooks/useMyMate';
import { pickersBySong } from '../utils/pickers';
import { LiveStreamPlayer } from './LiveStreamPlayer';
import { useGroupView } from '../hooks/useGroupView';
import { GroupMenu } from './GroupMenu';
import { Icon } from './icons/Icon';
import { SongsReleaseCountdown } from './SongsReleaseCountdown';
import { PreCountdownGuide } from './PreCountdownGuide';
import { useAuth } from '../context/AuthContext';
import { useCountdownSettings } from '../hooks/useCountdownSettings';

interface PublicHomeProps {
  /** Show the hero TV Mode button. Logged-in users get it in the navbar instead. */
  showTvButton?: boolean;
  /** Opens the login modal. Only passed for logged-out visitors, who then see a login prompt under the countdown timer. */
  onLoginClick?: () => void;
  /** Visitors: open the Join screen (needs the group's join code) */
  onJoinClick?: () => void;
  /** Opens Mates & Picks (or the login box for logged-out visitors). Before the countdown this is the "Add you and your mates" button. */
  onVoteClick?: () => void;
}

export const PublicHome: React.FC<PublicHomeProps> = ({ showTvButton = true, onLoginClick, onJoinClick, onVoteClick }) => {
  const { isPlayer } = useAuth();
  const { familyMembers, countdownResults, hottest200Results, songs, getProfileForMember, winnerPickAvailable } = useApp();
  const [selectedProfile, setSelectedProfile] = useState<MemberProfile | null>(null);
  const countdown = useCountdown();
  const countdownStarted = countdown.isStarted;
  const { countdownDate } = useCountdownSettings();
  const [showDetailedBreakdown, setShowDetailedBreakdown] = useState(false);

  const { visibleMembers, selectedGroup } = useGroupView();
  const leaderboard = getLeaderboard(visibleMembers, countdownResults, hottest200Results);
  const [myMateId] = useMyMate();
  const pickers = useMemo(() => pickersBySong(visibleMembers), [visibleMembers]);
  const totalResults = countdownResults.length + hottest200Results.length;
  // Before anyone has voted (or there are no songs to vote for) these sections have nothing to show
  const hasSongsToPick = songs.length > 0;
  const hasPredictions = visibleMembers.some((m) => m.votes.length > 0 || !!m.winnerSongId);
  // Before results, the section below only has the welcome (needs songs), the "It's happening" note or predictions.
  // Leave it out entirely when none apply, so the countdown hero can meet the footer.
  const hasLeaderboardContent = totalResults > 0 || countdownStarted || hasSongsToPick || hasPredictions;

  // Calculate awards when Hottest 100 is complete
  const awards = calculateAwards(visibleMembers, songs, countdownResults, hottest200Results);
  const isHottest100Complete = countdownResults.length === 100;
  const isHottest200Complete = hottest200Results.length === 100;

  // Get the #1 song if available
  const numberOneSong = countdownResults.find(r => r.position === 1);
  const numberOneSongData = numberOneSong ? songs.find(s => s.id === numberOneSong.songId) : null;

  // Determine which countdown to feature
  const hasHottest200Started = hottest200Results.length > 0;

  // Get current highest song from active countdown
  let currentHighestResult;
  if (hasHottest200Started) {
    // Show highest from Hottest 200 (101-200)
    currentHighestResult = [...hottest200Results].sort((a, b) => a.position - b.position)[0];
  } else {
    // Show highest from Hottest 100, but not if #1 is revealed
    if (!numberOneSong) {
      currentHighestResult = [...countdownResults].sort((a, b) => a.position - b.position)[0];
    }
  }
  const currentHighestSong = currentHighestResult ? songs.find(s => s.id === currentHighestResult.songId) : null;

  // For countdown progress widget
  const displayResults = hasHottest200Started ? hottest200Results : countdownResults;
  const recentResults = [...displayResults].sort((a, b) => a.position - b.position);

  // Get stored quip for most recent countdown entry
  const countdownQuip = useMemo(() => {
    if (recentResults.length === 0) return '';
    return recentResults[0].quip || '';
  }, [recentResults]);

  // Calculate podium quip based on leaderboard state
  const podiumQuip = useMemo(() => {
    if (leaderboard.length === 0) return '';

    // Check if position 101 (Hottest 200 finale) has been revealed
    const hasPosition101 = hottest200Results.some(r => r.position === 101);

    // If Hottest 200 has started but position 101 hasn't been revealed yet, show no quip
    if (hottest200Results.length > 0 && !hasPosition101) {
      return '';
    }

    // Determine which position to use for the quip
    let currentPosition: number;

    if (hasPosition101) {
      // Always use position 101 for the grand finale quip
      currentPosition = 101;
    } else if (countdownResults.length > 0) {
      // Use the most recently revealed Hottest 100 position
      const sortedByPosition = [...countdownResults].sort((a, b) => a.position - b.position);
      currentPosition = sortedByPosition[0].position;
    } else {
      return '';
    }

    // Check if everyone has 0 score FIRST (no score state takes priority)
    const allZero = leaderboard.every(entry => entry.score === 0);
    if (allZero) {
      return getPodiumQuip(currentPosition, '', '', 0);
    }

    // Check for solo podium - only one person has points
    const peopleWithPoints = leaderboard.filter(entry => entry.score > 0);
    if (peopleWithPoints.length === 1) {
      const leader = peopleWithPoints[0].member.name;
      return getPodiumQuip(currentPosition, leader, '', 0, undefined, true);
    }

    // Check for ties in first place
    const firstPlaceScore = leaderboard[0].score;
    const tiedForFirst = leaderboard.filter(entry => entry.score === firstPlaceScore);

    if (tiedForFirst.length >= 3) {
      // Three-way tie (or more)
      const tiedNames = tiedForFirst.slice(0, 3).map(entry => entry.member.name);
      return getPodiumQuip(currentPosition, '', '', 0, tiedNames);
    } else if (tiedForFirst.length === 2) {
      // Two-way tie
      const tiedNames = tiedForFirst.map(entry => entry.member.name);
      return getPodiumQuip(currentPosition, '', '', 0, tiedNames);
    }

    // Normal update - leader vs loser
    const leader = leaderboard[0].member.name;
    const loser = leaderboard[leaderboard.length - 1].member.name;
    const margin = leaderboard.length > 1 ? leaderboard[0].score - leaderboard[1].score : leaderboard[0].score;
    return getPodiumQuip(currentPosition, leader, loser, margin);
  }, [countdownResults, hottest200Results, leaderboard]);

  // Countdown timer visibility is controlled by CSS :has() based on marker elements
  // This avoids React state sync issues that caused the "blink" bug
  const showCountdownTimerBase = countdown.isEnabled && !countdownStarted && !numberOneSong;
  const showNumberOneSong = numberOneSong && numberOneSongData && !hasHottest200Started;
  const hasBannerRightContent = (showCountdownTimerBase && songs.length === 0) || showNumberOneSong;
  // Nothing else to show yet (no songs, no results): the countdown timer becomes the centred feature of the page
  // Before the countdown the timer is always the centred feature at the top of Home
  const isCountdownFeature = showCountdownTimerBase && totalResults === 0;
  // Once the song list is out, Home is about rounding up everyone's picks
  // Visitors only get the timer and a login button; the guide is for signed-in Admin/Host
  const isPickingPhase = isCountdownFeature && hasSongsToPick && !onLoginClick;
  const isSplitBanner = hasBannerRightContent && !isCountdownFeature;

  return (
    <div className={`public-home min-h-screen ${totalResults > 0 ? 'is-live' : ''}`}>
      {/* Hero Section with Banner Background */}
      <div
        className={`hero-banner ${isCountdownFeature ? 'hero-banner--feature' : ''} ${isPickingPhase ? 'hero-banner--picking' : ''} relative py-6 sm:py-20 mb-8`}
      >
        <div className="hero-banner-content relative max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className={`hero-banner-grid grid grid-cols-1 ${isSplitBanner ? 'xl:grid-cols-2' : ''} gap-8 lg:gap-12 items-center`}>
            {/* Title and Progress */}
            <div className={`hero-title-section text-white ${isSplitBanner ? 'text-center xl:text-left' : 'text-center'}`}>
              <GroupMenu variant="hero" className="hero-group-name mb-3 sm:mb-4" />
              <h1 className="hero-title text-2xl sm:text-5xl lg:text-6xl 2xl:text-7xl font-black mb-4 drop-shadow-lg">
                {hasHottest200Started ? 'Triple J Hottest 200 Tracker' : 'Triple J Hottest 100 Tracker'}
              </h1>
              <p className={`hero-subtitle ${isCountdownFeature ? 'text-balance' : 'hidden md:block'} text-lg sm:text-2xl 2xl:text-3xl font-semibold mb-8 drop-shadow-md`}>
                {isCountdownFeature && hasSongsToPick
                  ? "Picks are open. Get you and your mates in before the countdown."
                  : isCountdownFeature
                  ? 'The song list is coming. Round up your mates.'
                  : totalResults === 0
                  ? 'The countdown is on. Results land here as they play.'
                  : hasHottest200Started
                  ? `${hottest200Results.length} songs revealed • ${visibleMembers.length} competitors`
                  : `${countdownResults.length} songs revealed • ${visibleMembers.length} competitors`}
              </p>

              {/* Progress Bar */}
              {totalResults > 0 && (
                <div className="hero-progress-container max-w-2xl lg:max-w-none">
                  <div className="hero-progress-bar bg-white/20 backdrop-blur-sm rounded-full h-8 overflow-hidden border-2 border-white/40">
                    <div
                      className="hero-progress-fill bg-gradient-to-r from-yellow-400 via-primary-400 to-secondary-400 h-full flex items-center justify-center font-black text-white text-sm transition-all"
                      style={{
                        width: hasHottest200Started
                          ? `${(hottest200Results.length / 100) * 100}%`
                          : `${(countdownResults.length / 100) * 100}%`
                      }}
                    >
                      {hasHottest200Started
                        ? hottest200Results.length > 10 && `${hottest200Results.length}/100`
                        : countdownResults.length > 10 && `${countdownResults.length}/100`}
                    </div>
                  </div>
                  <p className="hero-progress-text hidden md:block text-white/90 text-sm mt-2 font-semibold">
                    Hottest 100: {countdownResults.length}/100 revealed
                    {hottest200Results.length > 0 && ` • Hottest 200: ${hottest200Results.length}/100`}
                  </p>
                </div>
              )}

              {!isCountdownFeature && <div className={`hero-tv-button-container hero-actions mt-6 flex flex-wrap gap-3 justify-center ${isSplitBanner ? 'xl:justify-start' : ''}`}>
                {/* TV Mode Button - large screens only, for visitors without the navbar */}
                {showTvButton && (
                  <a
                    href="#tv"
                    className="hero-tv-button hidden lg:inline-block py-3 px-6"
                  >
                    <Icon name="tv" /> TV Mode
                  </a>
                )}
                <LiveStreamPlayer />
              </div>}
            </div>

            {/* Countdown Timer - visibility controlled by CSS :has() to avoid React state blink issues */}
            {/* Hidden marker element for CSS :has() detection */}
            {songs.length > 0 && <span data-has-songs hidden />}

            {showCountdownTimerBase && (
              <div className="countdown">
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
                    <SongsReleaseCountdown className="mt-4 text-white/90 text-center" />
                    {countdownDate && (
                      <p className="countdown-date">
                        {countdownDate.toLocaleString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}
                      </p>
                    )}
                    {onLoginClick ? (
                      <div className="countdown-login">
                        <p className="countdown-login-text">{hasSongsToPick ? 'Join or log in to add you and your mates' : 'Join or log in to add mates and your picks'}</p>
                        <div className="countdown-login-buttons">
                          {onJoinClick && (
                            <button type="button" onClick={onJoinClick} className="countdown-login-button countdown-join-button">
                              <Icon name="people" /> Join
                            </button>
                          )}
                          <button type="button" onClick={onLoginClick} className="countdown-login-button">
                            <Icon name="unlock" /> Log in
                          </button>
                        </div>
                      </div>
                    ) : isPickingPhase && onVoteClick && (
                      <div className="countdown-cta">
                        <button type="button" onClick={onVoteClick} className="countdown-cta-button">
                          <Icon name="people" /> {isPlayer ? 'Your picks' : 'Add you and your mates'}
                        </button>
                        <div className="countdown-cta-links">
                        <a href="#how-it-works" className="countdown-cta-link"
                          onClick={(e) => { e.preventDefault(); document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' }); }}>
                          How it works
                        </a>
                        </div>
                      </div>
                    )}
              </div>
            )}

            {/* #1 Song Card - Only when available and Hottest 200 NOT started */}
            {showNumberOneSong && (
              <CurrentSongCard
                key={numberOneSongData.id}
                song={numberOneSongData}
                position={1}
                pickedBy={pickers.get(numberOneSongData.id)}
                myMateId={myMateId}
                isNumberOne
                variant="home"
                size="lg"
                className="xl:justify-end"
                cardClassName="song-reveal"
              />
            )}
          </div>
        </div>
      </div>

      <div className="main-content max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8 pb-4 sm:pb-12">
        {totalResults > 0 && (
          <MyStanding
            members={visibleMembers}
            allMembers={familyMembers}
            countdownResults={countdownResults}
            hottest200Results={hottest200Results}
          />
        )}
        {/* Current Highest Song Card + Countdown Progress - Side by side on md+ */}
        {currentHighestResult && currentHighestSong && totalResults > 0 && (
          <div className="current-song-and-progress mb-6 sm:mb-12 grid grid-cols-1 xl:grid-cols-3 gap-6 lg:gap-8">
            {/* Current Highest Song Card */}
            <CurrentSongCard
              key={currentHighestSong.id}
              song={currentHighestSong}
              position={currentHighestResult.position}
              pickedBy={pickers.get(currentHighestSong.id)}
              myMateId={myMateId}
              variant="home"
              size="md"
              className="xl:justify-start"
              cardClassName="song-reveal"
            />

            {/* Countdown Progress Widget */}
            <div className="countdown-widget-wrapper xl:col-span-2">
              <CountdownProgressWidget
                songs={songs}
                countdownResults={countdownResults}
                hottest200Results={hottest200Results}
                recentResults={recentResults}
                numberOneSong={numberOneSong}
                pickers={pickers}
                myMateId={myMateId}
                compact
                showProgress={false}
              />

              {/* Commentator Quip */}
              <CountdownQuip quip={countdownQuip} />
            </div>
          </div>
        )}

        {/* Current Highest Song Card - Solo display when no countdown results yet */}
        {currentHighestResult && currentHighestSong && totalResults === 0 && (
          <div className="current-song-solo mb-6 sm:mb-12">
            <CurrentSongCard
              song={currentHighestSong}
              position={currentHighestResult.position}
              variant="home"
              size="2xl"
            />
          </div>
        )}

        {isPickingPhase && (
          <PreCountdownGuide
            members={visibleMembers}
            songCount={songs.length}
            winnerPickAvailable={winnerPickAvailable}
            countdownDate={countdownDate}
            myMateId={myMateId}
            getProfileForMember={getProfileForMember}
            onSelectProfile={setSelectedProfile}
            onAddClick={onVoteClick}
          />
        )}

        {/* Leader Podium - Visual representation of top 3 */}
        {!isCountdownFeature && leaderboard.length > 0 && hasLeaderboardContent && (
          <div className="leaderboard-section mb-6 sm:mb-12">

            {/* Conditional Layout: Podium + Leaderboard OR Countdown + Leaderboard OR just Leaderboard */}
            {currentHighestResult && currentHighestSong ? (
              // Featured song is showing above, so show podium + leaderboard side by side on md+
              <>
              <div className="podium-leaderboard-layout grid grid-cols-1 xl:grid-cols-3 gap-6 lg:gap-10">
                {/* Podium Visualization (Top 3) + Commentary */}
                {/* On phones the leaderboard already shows the top 3, so only the quip stays until the final podium */}
                <div className={`podium-section ${isHottest200Complete ? '' : 'is-quip-only'}`}>
                  <h2 className={`podium-title ${isHottest200Complete ? '' : 'hidden md:block'} text-center text-2xl sm:text-4xl font-black mb-2 bg-gradient-to-r from-primary-600 to-secondary-600 bg-clip-text text-transparent`}>
                {hottest200Results.length === 100 ? "Winners Podium" : "Current Standings"}</h2>
                <p className="podium-subtitle hidden md:block text-center text-gray-600 text-sm sm:text-base mb-5">Who's leading the pack?</p>
                  <div className={isHottest200Complete ? '' : 'hidden md:block'}>
                    <Podium
                      entries={leaderboard}
                      isComplete={hottest200Results.length === 100}
                    />
                  </div>

                  {/* Podium Commentator Quip */}
                  <CountdownQuip quip={podiumQuip} />
                </div>

                <HomeLeaderboard
                  leaderboard={leaderboard}
                  songs={songs}
                  countdownResults={countdownResults}
                  hottest200Results={hottest200Results}
                  myMateId={myMateId}
                  onSelectProfile={setSelectedProfile}
                  onShowBreakdown={() => setShowDetailedBreakdown(true)}
                />
              </div>
                {!hasHottest200Started && (
                  <TippedToWin
                    songs={songs}
                    familyMembers={visibleMembers}
                    countdownResults={countdownResults}
                    hottest200Results={hottest200Results}
                  />
                )}
              </>
            ) : totalResults > 0 ? (
              // No featured song, show podium + countdown + leaderboard
              <>
                {/* Podium Display for Top 3 */}
                <div className={`podium-standalone ${isHottest200Complete ? '' : 'hidden md:block'} mb-8`}>
                  <Podium
                    entries={leaderboard}
                    isComplete={hottest200Results.length === 100}
                  />
                </div>

                {/* Podium Commentator Quip */}
                <CountdownQuip quip={podiumQuip} />

                <div className="countdown-leaderboard-layout grid grid-cols-1 xl:grid-cols-3 gap-6 lg:gap-10">
                {/* Countdown Progress Widget - spans first column on the left */}
                <div className="countdown-widget-wrapper">
                  <CountdownProgressWidget
                    songs={songs}
                    countdownResults={countdownResults}
                    hottest200Results={hottest200Results}
                    recentResults={recentResults}
                    numberOneSong={numberOneSong}
                pickers={pickers}
                myMateId={myMateId}
                    showProgress={false}
                  />

                  {/* Commentator Quip */}
                  <CountdownQuip quip={countdownQuip} />
                </div>

                <HomeLeaderboard
                  leaderboard={leaderboard}
                  songs={songs}
                  countdownResults={countdownResults}
                  hottest200Results={hottest200Results}
                  myMateId={myMateId}
                  onSelectProfile={setSelectedProfile}
                  onShowBreakdown={() => setShowDetailedBreakdown(true)}
                />
                </div>
                {!hasHottest200Started && (
                  <TippedToWin
                    songs={songs}
                    familyMembers={visibleMembers}
                    countdownResults={countdownResults}
                    hottest200Results={hottest200Results}
                  />
                )}
              </>
            ) : (
              // No countdown results yet, just show member votes
              <>
                {/* Welcome Message - shown before/during countdown when no results yet */}
                {!countdownStarted ? (hasSongsToPick &&
                  <div className="welcome-message bg-gradient-to-r from-primary-100 via-yellow-50 to-primary-100 border-2 border-primary-300 rounded-xl p-4 sm:p-6 mb-6">
                    <div className="welcome-message-content text-center">
                      <h3 className="welcome-message-title text-lg sm:text-2xl font-black text-gray-800 mb-2 sm:mb-3">G'day Legends!</h3>
                      <div className="welcome-message-text text-sm sm:text-base text-gray-700 space-y-2 sm:space-y-3 mx-auto">
                        <p><strong>{hasPredictions
                          ? "Righto, here's how this works. You've chucked in your top 10 picks, and now we wait for Triple J to do their thing."
                          : "Righto, here's how this works. Chuck in your top 10 picks, then we wait for Triple J to do their thing."}</strong>
                        </p>
                        <p>
                          <strong>Scoring is dead simple:</strong> If your song cracks the Hottest 100, you score points based on how high it lands.
                          Position #100 gets you <span className="font-bold text-primary-600">101 points</span>, and if one of your picks somehow nabs the #1 spot,
                          that's a whopping <span className="font-bold text-primary-600">200 points</span>. Hottest 200 songs score 1 to 100. The higher the song, the more points you bag.
                        </p>
                        {winnerPickAvailable && <p>
                          <strong>Bonus round:</strong> pick the song you reckon takes out #1. It doesn't have to be in your top 10.
                          Call it right and you bag an extra <span className="font-bold text-primary-600">50 points</span>.
                        </p>}
                        <p className="text-gray-600 italic">
                          Good luck to all you legends. Stay hydrated, keep the snacks coming, and may your picks absolutely smash it.
                        </p>
                      </div>
                      {onVoteClick && (
                        <button
                          type="button"
                          onClick={onVoteClick}
                          className="welcome-vote-button mt-4 inline-flex items-center gap-2 rounded-lg bg-primary-600 px-6 py-3 font-bold text-white shadow-md transition hover:bg-primary-700"
                        >
                          <Icon name="music" /> Cast your votes
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="countdown-started-message bg-gradient-to-r from-red-100 via-primary-50 to-red-100 border-2 border-red-300 rounded-xl p-4 sm:p-6 mb-6">
                    <div className="countdown-started-content text-center">
                      <h3 className="countdown-started-title text-lg sm:text-2xl font-black text-gray-800 mb-2 sm:mb-3">
                        It's Happening!
                      </h3>
                      <div className="countdown-started-text text-sm sm:text-base text-gray-700 space-y-2 sm:space-y-3 max-w-2xl mx-auto">
                        <p>
                          The countdown has kicked off, but someone needs to actually log the results here.
                          Carl wasn't smart enough to make this thing update automatically, so we're doing it the old-fashioned way.
                        </p>
                        <p>
                          <strong>If you're free:</strong> Log in and head to the <span className="font-bold text-primary-600">Countdown Results</span> tab
                          to start adding songs as Triple J announces them. Don't all rush at once - one legend at a time will do the trick.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Before results the welcome overlaps the hero, so "you" sits below it */}
                {hasPredictions && (
                  <MyStanding
                    members={visibleMembers}
                    allMembers={familyMembers}
                    countdownResults={countdownResults}
                    hottest200Results={hottest200Results}
                  />
                )}

                {hasPredictions && (
                <div className="predictions-submitted bg-white rounded-2xl shadow-lg p-4 sm:p-6 border-2 border-primary-200">
                  <h3 className="predictions-submitted-title text-xl sm:text-2xl font-bold mb-4 text-gray-800">
                    Predictions Submitted
                  </h3>
                <div className="predictions-grid grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2">
                  {leaderboard.map((entry) => {
                    const profile = getProfileForMember(entry.member.id);
                    return (
                      <div
                        key={entry.member.id}
                        onClick={() => profile && setSelectedProfile(profile)}
                        className={`prediction-entry flex items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-lg bg-gray-50 ${profile ? 'cursor-pointer hover:bg-gray-100 transition' : ''}`}
                      >
                        <div className="prediction-member-info flex-1 min-w-0">
                          <div className="prediction-member-name-row flex items-center gap-2 flex-wrap">
                            <div className="prediction-member-name font-bold text-sm sm:text-lg text-gray-900">{entry.member.name}</div>
                            {profile && profile.label && (
                              <span className="prediction-member-label bg-gradient-to-r from-primary-400 to-secondary-400 text-white text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full whitespace-nowrap">
                                {profile.label}
                              </span>
                            )}
                          </div>
                          <div className="prediction-member-stats text-xs sm:text-sm text-gray-600">
                            {entry.member.votes.length}/10 predictions submitted
                            {entry.member.winnerSongId && <> · <Icon name="crown" title="Winner picked" /></>}
                          </div>
                        </div>
                        {entry.member.votes.length === 10 && (
                          <div className="prediction-complete-check text-green-600 text-xl"><Icon name="check" /></div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
                )}

              <MostPickedSongs songs={songs} familyMembers={visibleMembers} />
              <TippedToWin
                songs={songs}
                familyMembers={visibleMembers}
                countdownResults={countdownResults}
                hottest200Results={hottest200Results}
              />
              </>
            )}
          </div>
        )}

        {/* Awards Section - when Hottest 100 is complete, hidden while Hottest 200 is in progress */}
        {isHottest100Complete && awards.length > 0 && (!hasHottest200Started || isHottest200Complete) && (
          <div className="awards-section mb-6 sm:mb-12">
            <div className="awards-header text-center mb-6">
              <h2 className="awards-title text-2xl sm:text-4xl font-black mb-2 bg-gradient-to-r from-yellow-600 via-primary-600 to-secondary-600 bg-clip-text text-transparent">
                <span className="text-yellow-600"><Icon name="trophy" /></span> {isHottest200Complete ? 'Hottest 200' : 'Hottest 100'} Awards <span className="text-yellow-600"><Icon name="trophy" /></span>
              </h2>
              <p className="awards-subtitle text-gray-600 text-xs sm:text-sm">Celebrating our champions!</p>
            </div>
            <div className="awards-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-6">
              {awards.map((award) => (
                <div
                  key={award.id}
                  className="award-card bg-gradient-to-br from-yellow-50 to-primary-50 rounded-xl p-3 sm:p-4 shadow-xl border-2 border-yellow-400 hover:border-yellow-500 hover:shadow-2xl transition-all transform hover:-translate-y-1"
                >
                  <div className="award-card-content text-center">
                    <div className='award-label flex sm:block items-start gap-3 sm:gap-0 mb-2 sm:mb-0 w-fit mx-auto'>
                      <div className="award-emoji text-3xl sm:text-4xl sm:mb-2 flex-shrink-0"><Icon name={award.icon} size="1.1em" /></div>
                      <div className="award-text flex-1 min-w-0 text-left sm:text-center">
                        <h4 className="award-name font-black text-sm sm:text-lg text-gray-800 mb-1 sm:mb-2">
                          {award.title}
                        </h4>
                        <p className="award-description text-[11px] sm:text-xs text-gray-600 mb-0 sm:mb-3">
                          {award.description}
                        </p>
                      </div>
                    </div>
                    <div className="award-winner-row flex flex-col sm:flex-row items-center justify-center gap-2 flex-wrap">
                      <div className="award-winner-badge bg-gradient-to-r from-primary-500 to-secondary-500 text-white font-bold text-sm sm:text-base py-1.5 px-2.5 sm:py-2 sm:px-3 rounded-full shadow-lg">
                        {award.winnerName}
                      </div>
                      {award.details && (
                        <p className="award-details text-[10px] sm:text-[11px] text-gray-500 italic">
                          {award.details}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {leaderboard.length === 0 && selectedGroup && (
          <div className="empty-state text-center py-16 text-gray-600">
            No one is in {selectedGroup.name} yet.
          </div>
        )}
      </div>

      {selectedProfile && (
        <ProfileModal profile={selectedProfile} onClose={() => setSelectedProfile(null)} />
      )}

      {/* Detailed Breakdown Modal */}
      {showDetailedBreakdown && (
        <div
          className="breakdown-modal-overlay fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setShowDetailedBreakdown(false)}
        >
          <div
            className="breakdown-modal bg-white rounded-lg shadow-xl max-w-[95vw] w-full p-4 sm:p-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="breakdown-modal-header flex items-center justify-between mb-4">
              <div className="breakdown-modal-header-text">
                <h3 className="breakdown-modal-title text-lg sm:text-2xl font-bold">Detailed Vote Breakdown</h3>
                <p className="breakdown-modal-subtitle text-xs sm:text-sm text-gray-600">
                  Complete breakdown of all votes and scores earned
                </p>
              </div>
              <button
                onClick={() => setShowDetailedBreakdown(false)}
                className="breakdown-modal-close text-gray-500 hover:text-gray-700 text-2xl flex-shrink-0 ml-4"
              >
                ×
              </button>
            </div>

            <DetailedBreakdownTable />
          </div>
        </div>
      )}
    </div>
  );
};
