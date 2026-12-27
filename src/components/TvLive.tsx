import React from 'react';
import type { CountdownResult, FamilyMember, Song } from '../types';
import { getPositionAdjective } from '../data/positionAdjectives';
import { COUNTDOWN_YEAR } from '../config/brand';
import { Icon } from './icons/Icon';
import { WinnerPickBadge } from './WinnerPick';
import { joinNames } from '../utils/winnerPick';
import { podiumSteps, PODIUM_DISPLAY_SLOTS } from '../utils/podium';
import { splitSongTitle } from '../utils/songTitle';
import { MateAvatar } from './MateAvatar';

// The pieces of TV mode's live layout (see TVMode.tsx and _tv.scss): the song playing now with its
// album art bleeding off the left edge, the climb to #1 along the bottom, and the standings.

interface NowPlayingProps {
  song: Song;
  position: number;
  isNumberOne?: boolean;
  pickedBy?: FamilyMember[];
  /** Home: the mate on this device, picked out among the pickers */
  myMateId?: string | null;
  children?: React.ReactNode;
}

/** Album art as a full-height backdrop that dissolves into the water, behind a huge position number */
export const TvNowArt: React.FC<{ song: Song }> = ({ song }) => (
  <div className="tv-now-art" aria-hidden="true">
    <div className="tv-now-art__fade">
      <div
        key={song.id}
        className={`tv-now-art__image ${song.thumbnail ? '' : 'is-empty'}`}
        style={song.thumbnail ? { backgroundImage: `url("${song.thumbnail}")` } : undefined}
      />
    </div>
  </div>
);

export const TvNowPlaying: React.FC<NowPlayingProps> = ({ song, position, isNumberOne = false, pickedBy, myMateId, children }) => {
  const label = isNumberOne ? `The #1 song of ${COUNTDOWN_YEAR}` : getPositionAdjective(position);
  const names = (pickedBy ?? []).map((p) => (p.id === myMateId ? 'You' : p.name));
  const { main, extra } = splitSongTitle(song.title);
  return (
    <div key={song.id} className={`tv-now ${isNumberOne ? 'is-number-one' : ''}`}>
      <div className="tv-now__position" aria-label={`Number ${position}`}>
        {isNumberOne ? <Icon name="crown" className="tv-now__crown" /> : <span className="tv-now__hash">#</span>}
        {position}
      </div>
      <div className="tv-now__label">{label}</div>
      <h2 className="tv-now__title">{main}</h2>
      {extra && <div className="tv-now__extra">{extra}</div>}
      <div className="tv-now__artist">
        <span>{song.artist}</span>
        {song.isAustralian && <span className="aus-badge">AUS</span>}
      </div>
      {names.length > 0 && (
        <div className="tv-now__pickers">
          <Icon name="check" /> {joinNames(names)}
        </div>
      )}
      {children}
    </div>
  );
};

interface ClimbProps {
  /** The countdown on air: positions 100→1, or 200→101 for the Hottest 200 */
  results: CountdownResult[];
  isHottest200: boolean;
}

/**
 * The climb to #1: one bar per song, rising from the first song played to the last. Played songs light up
 * in their heat colour, so how far through the countdown we are reads from across the room.
 */
export const TvClimb: React.FC<ClimbProps> = ({ results, isHottest200 }) => {
  const top = isHottest200 ? 101 : 1;
  const played = new Set(results.map((r) => r.position));
  const current = results.length ? Math.min(...results.map((r) => r.position)) : null;
  const count = results.length;
  const toGo = 100 - count;
  const bars = [];
  for (let i = 0; i < 100; i++) {
    const position = top + 99 - i;
    const state = position === current ? 'is-current' : played.has(position) ? 'is-played' : '';
    bars.push(
      <span
        key={position}
        className={`tv-climb__bar ${state}`}
        style={{ '--current-song': position, '--step': i } as React.CSSProperties}
      />
    );
  }
  return (
    <div className="tv-climb" aria-label={`${count} of 100 songs played`}>
      <div className="tv-climb__labels">
        <span className="tv-climb__done">
          <strong>{count}</strong> {isHottest200 ? 'of the Hottest 200 played' : 'played'}
        </span>
        <span className="tv-climb__left">
          {toGo > 0 ? <><strong>{toGo}</strong> to go</> : <><Icon name="crown" /> Done</>}
        </span>
      </div>
      <div className="tv-climb__bars">{bars}</div>
    </div>
  );
};

export interface StandingEntry {
  member: FamilyMember;
  score: number;
  rank: number;
  hits: number;
}

interface StandingsProps {
  entries: StandingEntry[];
  songs: Song[];
  countdownResults: CountdownResult[];
  hottest200Results: CountdownResult[];
  bumps: Map<string, number>;
  bumpId: number;
  isFinal: boolean;
  /** false: just the podium (Home lists everyone in its own leaderboard) */
  showField?: boolean;
  /** Home: tapping a name opens that mate's picks (TV mode leaves names plain) */
  onSelectMate?: (member: FamilyMember) => void;
}

/**
 * Top three on a podium (2 · 1 · 3), everyone else in tight frameless columns below it.
 * Ties never leave a step empty: the steps take the top three people, each showing their shared
 * rank (see podiumSteps).
 */
export const TvStandings: React.FC<StandingsProps> = ({ entries, songs, countdownResults, hottest200Results, bumps, bumpId, isFinal, showField = true, onSelectMate }) => {
  const anyScore = entries.some((e) => e.score > 0);
  const steps = anyScore ? podiumSteps(entries) : [];
  const onPodium = new Set(steps.flatMap((s) => s.entries).map((e) => e.member.id));
  const jointChampions = steps.filter((s) => s.rank === 1).reduce((n, s) => n + s.entries.length, 0) > 1;
  const field = entries.filter((e) => !onPodium.has(e.member.id));
  const crowded = field.length > 10;
  // Never three columns: under a three-step podium they read as belonging to the steps. The shrunk
  // block is laid out wider to make room (useFitToBox)
  const columns = field.length > 50 ? 6 : field.length > 36 ? 5 : 4;

  const delta = (id: string) =>
    bumps.has(id) ? <span key={bumpId} className="score-delta">+{bumps.get(id)}</span> : null;

  return (
    <div className="tv-standings">
      {steps.length > 0 && (
        <div className={`tv-podium ${isFinal ? 'is-final' : ''}`}>
          {PODIUM_DISPLAY_SLOTS.map((slot) => {
            const step = steps.find((s) => s.slot === slot);
            // Only empty when fewer than three mates have points
            if (!step) return <div key={`empty-${slot}`} className="tv-podium__step is-empty" />;
            const { rank, entries: group } = step;
            // Colour and height follow the shared rank: a tie for 1st is two gold steps
            const tier = Math.min(rank, 3);
            const lead = group[0];
            return (
              <div key={slot} className={`tv-podium__step tv-podium__step--${tier} ${group.some((e) => bumps.has(e.member.id)) ? 'score-bump' : ''}`}>
                <div className="tv-podium__names">
                  <div className={`tv-podium__avatars ${group.length > 1 ? 'is-group' : ''}`}>
                    {group.slice(0, 3).map((e) => <MateAvatar key={e.member.id} member={e.member} className="tv-podium__avatar" />)}
                  </div>
                  {isFinal && rank === 1 && <div className="tv-podium__champion"><Icon name="crown" /> {group.length > 1 ? 'Champions' : jointChampions ? 'Joint champion' : 'Champion'}</div>}
                  {group.slice(0, 3).map((e) => (
                    onSelectMate ? (
                      <button
                        key={e.member.id}
                        type="button"
                        className="tv-podium__name tv-podium__name--button"
                        onClick={() => onSelectMate(e.member)}
                        aria-label={`See ${e.member.name}'s picks`}
                      >
                        {e.member.name}
                      </button>
                    ) : (
                      <div key={e.member.id} className="tv-podium__name">{e.member.name}</div>
                    )
                  ))}
                  {group.length > 3 && <div className="tv-podium__more">+{group.length - 3} more</div>}
                  <div className="tv-podium__meta">
                    {group.length > 1 ? 'Tied' : `${step.sharedRank ? 'Tied · ' : ''}${lead.hits} of ${lead.member.votes.length}`}
                    {group.length === 1 && (
                      <WinnerPickBadge
                        member={lead.member}
                        songs={songs}
                        countdownResults={countdownResults}
                        hottest200Results={hottest200Results}
                        className="tv-pick-badge"
                      />
                    )}
                  </div>
                </div>
                <div className="tv-podium__block">
                  <div className="tv-podium__score">
                    {lead.score}
                    {group.map((e) => delta(e.member.id))[0]}
                  </div>
                  <div className="tv-podium__rank">{rank}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showField && field.length > 0 && (
        <ol className={`tv-field ${crowded ? 'is-crowded' : ''}`} style={{ '--tv-field-cols': columns } as React.CSSProperties}>
          {field.map((e) => (
            <li key={e.member.id} className={`tv-field__row ${bumps.has(e.member.id) ? 'score-bump' : ''}`}>
              <span className="tv-field__rank">{e.score > 0 ? e.rank : '–'}</span>
              <span className="tv-field__who">
                <MateAvatar member={e.member} className="tv-field__avatar" />
                <span className="tv-field__name">{e.member.name}</span>
                <span className="tv-field__meta">
                  {e.hits} of {e.member.votes.length}
                  <WinnerPickBadge
                    member={e.member}
                    songs={songs}
                    countdownResults={countdownResults}
                    hottest200Results={hottest200Results}
                    className="tv-pick-badge"
                  />
                </span>
              </span>
              <span className="tv-field__score">
                {e.score}
                {delta(e.member.id)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};

interface RecentProps {
  results: CountdownResult[];
  songs: Song[];
  pickers: Map<string, FamilyMember[]>;
  isNewArrival: (r: CountdownResult) => boolean;
}

/** The few songs before the one playing now, as a row of record-like art discs */
export const TvRecent: React.FC<RecentProps> = ({ results, songs, pickers, isNewArrival }) => {
  if (results.length === 0) return null;
  return (
    <div className="tv-recent">
      {results.map((r) => {
        const song = songs.find((s) => s.id === r.songId);
        if (!song) return null;
        const names = (pickers.get(song.id) ?? []).map((p) => p.name);
        return (
          <div
            key={r.songId}
            className={`tv-recent__item ${isNewArrival(r) ? 'song-arrival' : ''}`}
            style={{ '--current-song': r.position } as React.CSSProperties}
          >
            <div className="tv-recent__disc" style={song.thumbnail ? { backgroundImage: `url("${song.thumbnail}")` } : undefined}>
              <span className="tv-recent__pos">{r.position}</span>
            </div>
            <div className="tv-recent__text">
              <div className="tv-recent__title">{song.title}</div>
              <div className="tv-recent__artist">{song.artist}</div>
              {names.length > 0 && <div className="tv-recent__pickers">{joinNames(names)}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
};
