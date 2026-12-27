import React, { useMemo, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getLeaderboard } from '../utils/scoring';
import { getPodiumQuip } from '../data/podiumQuips';
import { useCountdownSettings } from '../hooks/useCountdownSettings';
import { useSecondsLeft } from '../hooks/useSecondsLeft';
import { brand, COUNTDOWN_YEAR } from '../config/brand';
import { useGroupView } from '../hooks/useGroupView';
import { useTvRehearsal } from '../hooks/useTvRehearsal';
import { useNewArrivals } from '../hooks/useNewArrivals';
import { useScoreBumps } from '../hooks/useScoreBumps';
import { getHeatStage, getTvIntensity } from '../utils/heat';
import { TvAtmosphere, TvBubbles, RehearsalControls } from './TvEffects';
import { Icon } from './icons/Icon';
import { getTippedSongs, tipCallout } from '../utils/winnerPick';
import { TvScreenControls } from './TvScreenControls';
import { useWakeLock } from '../hooks/useWakeLock';
import { isCastReceiver } from '../utils/cast';
import { pickersBySong } from '../utils/pickers';
import { TvNowArt, TvNowPlaying, TvClimb, TvStandings, TvRecent } from './TvLive';
import { useFitToBox } from '../hooks/useFitToBox';
import { MateAvatar } from './MateAvatar';
import { TvPreShow } from './TvPreShow';
import { LAST_MINUTE_SECONDS, LAST_SECONDS, PRE_SHOW_SECONDS, finalHeatPosition, preShowPreviewMinutes, LAST_CALL_SECONDS, preShowSlides, unfinishedMates } from '../utils/preShow';

// TV Mode - Simplified view for large screens
export const TVMode: React.FC = () => {
  const live = useApp();
  const { getProfileForMember, winnerPickAvailable } = live;
  const rehearsal = useTvRehearsal(live.songs);
  const { songs, countdownResults, hottest200Results } = rehearsal.active ? rehearsal.data : live;
  const { countdownDate } = useCountdownSettings();
  // ?preshow=12 plays countdown day as if the start were 12 minutes away
  const [previewStart] = useState(() => {
    const minutes = preShowPreviewMinutes();
    return minutes === null ? null : new Date(Date.now() + minutes * 60_000);
  });
  const startsAt = previewStart ?? countdownDate;
  const secondsLeft = useSecondsLeft(startsAt);
  // Shrinks the song + standings column if it would run past the bottom of the TV
  const leftFitRef = useFitToBox<HTMLDivElement>();
  const rightFitRef = useFitToBox<HTMLDivElement>();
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

  const { visibleMembers: partyMembers, selectedGroups, groupKey, partyMissing, partyUnavailable } = useGroupView();
  // Asked for a party this screen can't see: nobody, never other parties' mates
  const visibleMembers = useMemo(() => (partyMissing ? [] : partyMembers), [partyMissing, partyMembers]);
  const membersWithPicks = visibleMembers.filter((m) => m.votes.length > 0 || !!m.winnerSongId);
  const pickers = useMemo(() => pickersBySong(visibleMembers), [visibleMembers]);

  // On a Chromecast the page is the TV itself: no on-screen controls, nothing to keep awake
  const onCastReceiver = useMemo(() => isCastReceiver(), []);
  useWakeLock(!onCastReceiver);
  const screenControls = onCastReceiver ? null : (
    <TvScreenControls
      groupKey={groupKey}
      hiddenPartyIds={selectedGroups.filter(g => g.hidden).map(g => g.id).join(',')}
      raised={rehearsal.active}
    />
  );
  const partyNotice = (
    <p className="tv-party-notice">
      This party can't be shown here. If it's a hidden one, log in on your phone and cast it again.
    </p>
  );
  const leaderboard = getLeaderboard(visibleMembers, countdownResults, hottest200Results);
  const totalResults = countdownResults.length + hottest200Results.length;
  const playedSongIds = useMemo(
    () => new Set([...countdownResults, ...hottest200Results].map((r) => r.songId)),
    [countdownResults, hottest200Results]
  );
  const { bumps, bumpId } = useScoreBumps(leaderboard);

  // The lowest position revealed so far in the active broadcast drives TV intensity
  const activeResults = hottest200Results.length > 0 ? hottest200Results : countdownResults;
  const currentPosition = activeResults.length > 0 ? Math.min(...activeResults.map(r => r.position)) : null;

  // Pre-countdown mode: countdown enabled, not started, no results
  // The songs.length check is now handled by CSS :has() to avoid React state blink issues
  const isPreCountdownModeBase = !rehearsal.active && !!secondsLeft && totalResults === 0;
  // The last ten minutes warm the screen up as if they were the climb to #1
  const finalPosition = isPreCountdownModeBase ? finalHeatPosition(secondsLeft) : null;
  const heatPosition = currentPosition ?? finalPosition;
  const heatStage = getHeatStage(heatPosition);
  const revealKey = activeResults.find(r => r.position === currentPosition)?.songId ?? null;

  useEffect(() => {
    const body = document.body;
    body.dataset.tvStage = heatStage;
    body.style.setProperty('--tv-intensity', String(getTvIntensity(heatPosition)));
    if (rehearsal.active) {
      if (currentPosition != null) body.style.setProperty('--current-song', String(currentPosition));
      else body.style.removeProperty('--current-song');
    }
  }, [heatStage, currentPosition, heatPosition, rehearsal.active]);

  // With no songs in yet AppContext leaves the colour alone, so the final minutes can drive it
  useEffect(() => {
    if (finalPosition === null) return;
    document.body.style.setProperty('--current-song', String(finalPosition));
    return () => { document.body.style.removeProperty('--current-song'); };
  }, [finalPosition]);

  useEffect(() => () => {
    delete document.body.dataset.tvStage;
    document.body.style.removeProperty('--tv-intensity');
  }, []);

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

  // Winner pick bonus: a callout when a tip goes out, lands at #3 or #2, or calls the #1
  const tippedSongs = useMemo(
    () => getTippedSongs(visibleMembers, songs, countdownResults, hottest200Results),
    [visibleMembers, songs, countdownResults, hottest200Results]
  );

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
    // The loser is the last mate who actually picked something, not someone who never played
    const playing = leaderboard.filter(entry => entry.member.votes.length > 0 || entry.score > 0);
    const loser = (playing.length > 0 ? playing : leaderboard)[(playing.length > 0 ? playing : leaderboard).length - 1].member.name;
    const margin = leaderboard.length > 1 ? leaderboard[0].score - leaderboard[1].score : leaderboard[0].score;
    return getPodiumQuip(currentPosition, leader, loser, margin);
  }, [countdownResults, hottest200Results, leaderboard]);

  const preShow = useMemo(() => preShowSlides(visibleMembers, songs), [visibleMembers, songs]);

  // Like a TV channel's logo: small, top corner, with the party's name
  const channelBug = (
    <div className="tv-bug">
      {selectedGroups.length > 0 && (
        <span className="tv-bug__group">
          {selectedGroups.length === 1 && selectedGroups[0].emoji && <span className="mr-2">{selectedGroups[0].emoji}</span>}
          {selectedGroups.map(g => g.name).join(' + ')}
        </span>
      )}
      {onCastReceiver
        ? <img src={brand.images.logo} alt={`${brand.appName} logo`} className="tv-bug__logo" />
        : <a href="#home"><img src={brand.images.logo} alt={`${brand.appName} logo`} className="tv-bug__logo" /></a>}
    </div>
  );

  // Pre-countdown: the brand, a big timer and who's in. No cards or boxes, just type on the water.
  if (isPreCountdownModeBase && secondsLeft && startsAt) {
    const days = Math.floor(secondsLeft / 86400);
    const hours = Math.floor((secondsLeft % 86400) / 3600);
    const units = ([
      [days, 'days'],
      [hours, 'hours'],
      [Math.floor((secondsLeft % 3600) / 60), 'minutes'],
      [secondsLeft % 60, 'seconds'],
    ] as [number, string][])
      // On the day, units that have run out make room for the rest
      .filter(([, unit]) => secondsLeft > PRE_SHOW_SECONDS || (unit !== 'days' && (unit !== 'hours' || hours > 0)));

    // The last minute is just the seconds, and the last ten fill the screen
    if (secondsLeft <= LAST_MINUTE_SECONDS) {
      const isLast = secondsLeft <= LAST_SECONDS;
      return (
        <div className="tv-screen">
          {screenControls}
          <TvBubbles stage="fever" />
          <div className={`tv-final ${isLast ? 'is-last' : ''}`} id="tv-mode-container">
            {!isLast && <div className="tv-pre__kicker">The countdown starts in</div>}
            <div key={isLast ? secondsLeft : 'minute'} className="tv-final__number">{secondsLeft}</div>
            {!isLast && <div className="tv-pre__unit-label">seconds</div>}
          </div>
        </div>
      );
    }

    // Countdown day: slides about the party's mates and picks take the place of the list of names,
    // which stays when there's nothing worth a slide
    const lastCall = secondsLeft <= LAST_CALL_SECONDS ? unfinishedMates(visibleMembers, winnerPickAvailable) : [];
    const isShowDay = secondsLeft <= PRE_SHOW_SECONDS && songs.length > 0 && preShow.length + lastCall.length > 0;
    // A crowd gets columns across the whole screen (aiming for 8 rows), and the logo makes room by moving to the corner
    const isCrowd = !isShowDay && songs.length > 0 && membersWithPicks.length > 8;
    const columns = Math.min(5, Math.max(3, Math.ceil(membersWithPicks.length / 8)));
    const crowdVars = { '--tv-mate-cols': columns, '--tv-mate-rows': Math.ceil(membersWithPicks.length / columns) } as React.CSSProperties;
    return (
      <div className="tv-screen">
        {!onCastReceiver && <a href="#home" className="home-link"><Icon name="arrow-left" /> Back to Home</a>}
        {screenControls}
        <TvBubbles stage={heatStage === 'finale' ? 'fever' : heatStage} />

        {/* Hidden marker element for CSS :has() detection */}
        {songs.length > 0 && <span data-has-songs hidden />}

        <div className="tv-pre-countdown" id="tv-mode-container">
          {(isShowDay || isCrowd) && channelBug}
          <div ref={preCountdownFitRef} className={`tv-fit tv-pre ${isCrowd ? 'is-crowd' : ''} ${isShowDay ? 'is-show' : ''} ${finalPosition !== null ? 'is-heating' : ''}`} style={crowdVars}>
            {!isShowDay && !isCrowd && <img src={brand.images.logo} alt={`${brand.appName} logo`} className="tv-pre__logo" />}

            <div className="tv-pre__kicker">{previewStart ? 'Preview: the countdown starts in' : 'The countdown starts in'}</div>
            <div className="tv-pre__timer">
              {units.map(([value, unit]) => (
                <div key={unit} className="tv-pre__unit">
                  <div className="tv-pre__number">{String(value).padStart(2, '0')}</div>
                  <div className="tv-pre__unit-label">{unit}</div>
                </div>
              ))}
            </div>

            {partyUnavailable && partyNotice}

            {/* Only mates who've picked something, and only once there are songs to pick from */}
            {isShowDay && (
              <TvPreShow
                slides={preShow}
                unfinished={lastCall}
                profileFor={getProfileForMember}
                startsAt={startsAt}
              />
            )}
            {!isShowDay && songs.length > 0 && membersWithPicks.length > 0 && (
              <div className="tv-pre__mates">
                <div className="tv-pre__kicker">{membersWithPicks.length} {membersWithPicks.length === 1 ? 'mate' : 'mates'} in</div>
                <ul className="tv-pre__chips">
                  {membersWithPicks.map((member) => {
                    const profile = getProfileForMember(member.id);
                    const ready = member.votes.length === 10;
                    return (
                      <li key={member.id} className={`tv-pre__chip ${ready ? 'is-ready' : ''}`}>
                        <MateAvatar member={member} />
                        <span className="tv-pre__chip-text">
                          <span className="tv-pre__chip-name">{member.name}</span>
                          {profile?.label && <span className="tv-pre__chip-label">{profile.label}</span>}
                        </span>
                        <span className="tv-pre__chip-picks">
                          {ready ? <Icon name="check" /> : `${member.votes.length}/10`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const featured = numberOneSong && numberOneSongData && !hasHottest200Started
    ? { song: numberOneSongData, position: 1, isNumberOne: true }
    : currentHighestResult && currentHighestSong
      ? { song: currentHighestSong, position: currentHighestResult.position, isNumberOne: false }
      : null;
  const isFinal = hottest200Results.length === 100;
  const earlier = recentResults.slice(featured ? 1 : 0, (featured ? 1 : 0) + 3);

  return (
    <div className="tv-screen">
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

      <div className="tv-live" id="tv-mode-container">
        {featured && <TvNowArt song={featured.song} />}

        {channelBug}

        {/* Left: the song playing now */}
        <div className="tv-live__now">
          <div ref={leftFitRef} className="tv-fit tv-live__now-inner">
            {featured ? (
              <TvNowPlaying
                song={featured.song}
                position={featured.position}
                isNumberOne={featured.isNumberOne}
                pickedBy={pickers.get(featured.song.id)}
              >
                {/* Winner pick news for this song (out, +10 at #3, +20 at #2, called the #1); the full list stays on Home */}
                {(() => {
                  if (hasHottest200Started && !featured.isNumberOne) return null;
                  const line = tipCallout(featured.song.id, featured.position, tippedSongs);
                  return line ? (
                    <div className={`tv-now__callout ${featured.position <= 3 ? 'tv-winner-callout' : 'tv-tipped-knockout'}`}>
                      <Icon name="crown" /> {line}
                    </div>
                  ) : null;
                })()}
                {countdownQuip && <p className="tv-now__quip">“{countdownQuip}”</p>}
              </TvNowPlaying>
            ) : (
              <div className="tv-now tv-now--waiting">
                <div className="tv-now__label">{hasHottest200Started ? 'Hottest 200' : `Hottest 100 of ${COUNTDOWN_YEAR}`}</div>
                <h2 className="tv-now__title">{totalResults === 0 ? 'Get ready!' : `${totalResults} songs in`}</h2>
              </div>
            )}
          </div>
        </div>

        {/* Right: the standings, then the songs just before this one */}
        <div className="tv-live__board">
          <div ref={rightFitRef} className="tv-fit tv-live__board-inner">
            {partyUnavailable && partyNotice}
            {leaderboard.length > 0 && (
              <TvStandings
                entries={leaderboard.map((e) => ({
                  ...e,
                  rank: getRank(e.member.id),
                  hits: e.member.votes.filter((v) => playedSongIds.has(v.songId)).length,
                }))}
                songs={songs}
                countdownResults={countdownResults}
                hottest200Results={hottest200Results}
                bumps={bumps}
                bumpId={bumpId}
                isFinal={isFinal}
              />
            )}
            {podiumQuip && <p className="tv-board-quip">“{podiumQuip}”</p>}
            <TvRecent results={earlier} songs={songs} pickers={pickers} isNewArrival={isNewArrival} />
          </div>
        </div>

        {/* Bottom, full width: the climb to #1 */}
        <div className="tv-live__climb">
          <TvClimb results={displayResults} isHottest200={hasHottest200Started} />
        </div>
      </div>
    </div>
  );
};
