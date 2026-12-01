import React, { useMemo } from 'react';
import type { CountdownResult, FamilyMember, Song } from '../types';
import { COUNTDOWN_YEAR } from '../config/brand';
import { getTvIntensity } from '../utils/heat';
import { rankMap } from '../utils/ranks';
import { WINNER_PICK_BONUS } from '../utils/scoring';
import { getTippedSongs, getWinnerPickers, joinNames } from '../utils/winnerPick';
import { useScoreBumps } from '../hooks/useScoreBumps';
import { TvNowArt, TvNowPlaying, TvClimb, TvStandings } from './TvLive';
import { GroupMenu } from './GroupMenu';
import { LiveStreamPlayer } from './LiveStreamPlayer';
import { Icon } from './icons/Icon';

// Home's live stage, in TV mode's style: the song playing now over its album art with a huge
// position number, the podium, the climb to #1 and the countdown in numbers. No boxes or headings.
// Pieces and base styles are shared with TV mode (TvLive.tsx, _tv.scss); layout is in _home.scss.

interface HomeStageProps {
  songs: Song[];
  members: FamilyMember[];
  leaderboard: { member: FamilyMember; score: number }[];
  countdownResults: CountdownResult[];
  hottest200Results: CountdownResult[];
  pickers: Map<string, FamilyMember[]>;
  myMateId: string | null;
  countdownQuip: string;
  podiumQuip: string;
  showTvButton: boolean;
}

interface Stat {
  key: string;
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
}

export const HomeStage: React.FC<HomeStageProps> = ({
  songs,
  members,
  leaderboard,
  countdownResults,
  hottest200Results,
  pickers,
  myMateId,
  countdownQuip,
  podiumQuip,
  showTvButton,
}) => {
  const songById = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  const hasHottest200Started = hottest200Results.length > 0;
  const active = hasHottest200Started ? hottest200Results : countdownResults;
  const sorted = useMemo(() => [...active].sort((a, b) => a.position - b.position), [active]);
  const latest = sorted[0];
  const numberOne = countdownResults.find((r) => r.position === 1);

  // #1 stays the feature once it's in, until the Hottest 200 starts
  const featuredResult = numberOne && !hasHottest200Started ? numberOne : latest;
  const featuredSong = featuredResult ? songById.get(featuredResult.songId) : undefined;
  const isNumberOne = !!numberOne && featuredResult === numberOne;
  const isFinal = hottest200Results.length === 100;

  const { bumps, bumpId } = useScoreBumps(leaderboard);
  const ranks = useMemo(() => rankMap(leaderboard), [leaderboard]);
  const playedIds = useMemo(
    () => new Set([...countdownResults, ...hottest200Results].map((r) => r.songId)),
    [countdownResults, hottest200Results],
  );

  const tipped = useMemo(
    () => getTippedSongs(members, songs, countdownResults, hottest200Results),
    [members, songs, countdownResults, hottest200Results],
  );
  const winnerPickers = getWinnerPickers(members, countdownResults);
  const knockedOut = !isNumberOne && !hasHottest200Started && featuredResult
    ? tipped.find((t) => t.song.id === featuredResult.songId && t.status === 'out')
    : undefined;

  // The countdown in numbers
  const stats = useMemo<Stat[]>(() => {
    const out: Stat[] = [];
    const playedSongs = active.map((r) => songById.get(r.songId)).filter((s): s is Song => !!s);

    const aussie = playedSongs.filter((s) => s.isAustralian).length;
    if (playedSongs.length > 0) {
      out.push({
        key: 'aussie',
        label: 'Aussie songs',
        value: aussie,
        detail: `${Math.round((aussie / playedSongs.length) * 100)}% of ${hasHottest200Started ? 'the 200' : 'them'}`,
      });
    }

    const allVotes = members.flatMap((m) => m.votes);
    if (allVotes.length > 0) {
      const landed = allVotes.filter((v) => playedIds.has(v.songId)).length;
      out.push({ key: 'landed', label: 'Picks landed', value: landed, detail: `of ${allVotes.length} picks` });
    }

    if (leaderboard.length > 1 && leaderboard[0].score > 0) {
      const margin = leaderboard[0].score - leaderboard[1].score;
      const leaders = leaderboard.filter((e) => e.score === leaderboard[0].score).map((e) => e.member.name);
      out.push(
        margin === 0
          ? { key: 'lead', label: 'Out in front', value: 'Tied', detail: joinNames(leaders.slice(0, 3)) }
          : { key: 'lead', label: `${leaderboard[0].member.name} leads by`, value: margin, detail: 'points' },
      );
    }

    // The best call so far: the highest-placed song anyone picked
    const pickedResults = [...countdownResults, ...hottest200Results]
      .filter((r) => (pickers.get(r.songId)?.length ?? 0) > 0)
      .sort((a, b) => a.position - b.position);
    const best = pickedResults[0];
    const bestSong = best && songById.get(best.songId);
    if (best && bestSong) {
      out.push({
        key: 'best',
        label: 'Best call so far',
        value: `#${best.position}`,
        detail: <><span className="home-stat__song">{bestSong.title}</span> · {joinNames(pickers.get(best.songId)!.map((p) => p.name))}</>,
      });
    }

    // The group's favourite that hasn't played yet (only while there's still a countdown to come)
    if (!isFinal) {
      let fav: { song: Song; count: number } | undefined;
      for (const [songId, who] of pickers) {
        if (playedIds.has(songId) || who.length < 2) continue;
        const song = songById.get(songId);
        if (song && (!fav || who.length > fav.count)) fav = { song, count: who.length };
      }
      if (fav) {
        out.push({
          key: 'waiting',
          label: 'Still waiting on',
          value: fav.count,
          detail: <>mates want <span className="home-stat__song">{fav.song.title}</span></>,
        });
      }
    }
    return out;
  }, [active, songById, members, playedIds, leaderboard, countdownResults, hottest200Results, pickers, hasHottest200Started, isFinal]);

  const intensity = getTvIntensity(latest ? latest.position : null);

  return (
    <section
      className={`home-stage ${featuredSong ? 'has-art' : ''} ${isNumberOne ? 'is-number-one' : ''}`}
      style={{ '--tv-intensity': intensity } as React.CSSProperties}
      aria-label="The countdown, live"
    >
      {featuredSong && <TvNowArt song={featuredSong} />}
      {/* Darkens the very top, where the see-through header sits over the art */}
      <div className="home-stage__scrim" aria-hidden="true" />

      <div className="home-stage__inner">
        <div className="home-stage__top">
          <GroupMenu variant="hero" className="hero-group-name" />
          <div className="home-stage__actions">
            {showTvButton && (
              <a href="#tv" className="home-stage__tv hidden lg:inline-flex">
                <Icon name="tv" /> TV Mode
              </a>
            )}
            <LiveStreamPlayer />
          </div>
        </div>

        <div className="home-stage__grid">
          <div className="home-stage__now">
            {featuredSong && featuredResult ? (
              <TvNowPlaying
                song={featuredSong}
                position={featuredResult.position}
                isNumberOne={isNumberOne}
                pickedBy={pickers.get(featuredSong.id)}
                myMateId={myMateId}
              >
                {isNumberOne && tipped.length > 0 && (
                  <div className="tv-now__callout">
                    <Icon name="crown" />{' '}
                    {winnerPickers.length > 0
                      ? `Called it! ${joinNames(winnerPickers)} ${winnerPickers.length === 1 ? 'picks' : 'pick'} up +${WINNER_PICK_BONUS}`
                      : `Nobody called it. The ${WINNER_PICK_BONUS} bonus points stay in the bank.`}
                  </div>
                )}
                {knockedOut && (
                  <div className="tv-now__callout">
                    <Icon name="crown" /> That was {joinNames(knockedOut.names)}'s winner pick. Out at #{knockedOut.position}.
                  </div>
                )}
                {countdownQuip && !isNumberOne && <p className="tv-now__quip">“{countdownQuip}”</p>}
              </TvNowPlaying>
            ) : (
              <div className="tv-now tv-now--waiting">
                <div className="tv-now__label">{hasHottest200Started ? 'Hottest 200' : `Hottest 100 of ${COUNTDOWN_YEAR}`}</div>
                <h2 className="tv-now__title">The countdown is on</h2>
                <p className="tv-now__quip">Results land here as they play.</p>
              </div>
            )}
          </div>

          {leaderboard.length > 0 && leaderboard[0].score > 0 && (
            <div className={`home-stage__podium ${isFinal ? 'is-final' : ''}`}>
              <TvStandings
                entries={leaderboard.map((e) => ({
                  ...e,
                  rank: ranks.get(e.member.id) ?? 0,
                  hits: e.member.votes.filter((v) => playedIds.has(v.songId)).length,
                }))}
                songs={songs}
                countdownResults={countdownResults}
                hottest200Results={hottest200Results}
                bumps={bumps}
                bumpId={bumpId}
                isFinal={isFinal}
                showField={false}
              />
              {podiumQuip && <p className="tv-board-quip">“{podiumQuip}”</p>}
            </div>
          )}
        </div>

        <div className="home-stage__climb">
          <TvClimb results={active} isHottest200={hasHottest200Started} />
        </div>

        {stats.length > 0 && (
          <dl className="home-stats">
            {stats.map((s) => (
              <div key={s.key} className={`home-stat home-stat--${s.key}`}>
                <dt className="home-stat__label">{s.label}</dt>
                <dd className="home-stat__value">{s.value}</dd>
                {s.detail && <dd className="home-stat__detail">{s.detail}</dd>}
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
};
