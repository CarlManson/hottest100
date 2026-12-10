import React, { useMemo } from 'react';
import type { CountdownResult, FamilyMember, Song } from '../types';
import { openMateProps } from '../utils/openMate';
import { calculateEfficiency, calculateMaxPossibleScore } from '../utils/scoring';
import { rankMap, rankMovesSinceLastSong } from '../utils/ranks';
import { useApp } from '../context/AppContext';
import { useScoreBumps } from '../hooks/useScoreBumps';
import { WinnerPickBadge } from './WinnerPick';
import { Icon } from './icons/Icon';
import { RankAvatar } from './RankAvatar';

export interface LeaderboardEntry {
  member: FamilyMember;
  score: number;
}

interface HomeLeaderboardProps {
  leaderboard: LeaderboardEntry[];
  songs: Song[];
  countdownResults: CountdownResult[];
  hottest200Results: CountdownResult[];
  /** The mate using this device: their row is highlighted */
  myMateId?: string | null;
  /** Opens the mate's picks and AI write-up */
  onSelectMate: (member: FamilyMember) => void;
  onShowBreakdown: () => void;
}

/** Up/down arrow for places moved with the latest song */
const RankMove: React.FC<{ move: number | undefined }> = ({ move }) => {
  if (!move) return null;
  const up = move > 0;
  return (
    <span
      className={`rank-move ${up ? 'rank-move--up' : 'rank-move--down'}`}
      title={`${up ? 'Up' : 'Down'} ${Math.abs(move)} with the last song`}
    >
      {up ? '▲' : '▼'}{Math.abs(move)}
    </span>
  );
};

/** The Home page leaderboard card: one row per mate, live while the countdown runs */
export const HomeLeaderboard: React.FC<HomeLeaderboardProps> = ({
  leaderboard,
  songs,
  countdownResults,
  hottest200Results,
  myMateId,
  onSelectMate,
  onShowBreakdown,
}) => {
  const { getProfileForMember } = useApp();
  const { bumps, bumpId } = useScoreBumps(leaderboard);
  const ranks = useMemo(() => rankMap(leaderboard), [leaderboard]);
  const moves = useMemo(
    () => rankMovesSinceLastSong(leaderboard.map(e => e.member), countdownResults, hottest200Results),
    [leaderboard, countdownResults, hottest200Results],
  );
  const maxPossibleScore = calculateMaxPossibleScore(countdownResults, hottest200Results);
  const revealed = useMemo(
    () => new Set([...countdownResults, ...hottest200Results].map(r => r.songId)),
    [countdownResults, hottest200Results],
  );

  return (
    <div className="full-leaderboard xl:col-span-2 bg-white rounded-2xl shadow-lg p-2 sm:p-6 border-2 border-accent-light">
      <div className="leaderboard-header flex items-center justify-between mb-4 px-2 pt-2 sm:p-0">
        <h3 className="leaderboard-title text-xl sm:text-2xl font-bold text-gray-800">
          <span className="hidden md:inline">Full</span> Leaderboard
        </h3>
        <button
          onClick={onShowBreakdown}
          className="detailed-breakdown-button bg-gradient-to-r from-primary-500 to-secondary-500 hover:from-primary-600 hover:to-secondary-600 text-white px-3 sm:px-4 py-2 rounded-lg font-semibold text-xs sm:text-sm transition shadow-md hover:shadow-lg"
        >
          <Icon name="chart" /> Breakdown
        </button>
      </div>
      <div className="leaderboard-grid grid grid-cols-1 2xl:grid-cols-2 gap-2">
        {leaderboard.map((entry) => {
          const rank = ranks.get(entry.member.id) ?? 0;
          const matchCount = entry.member.votes.filter(vote => revealed.has(vote.songId)).length;
          const efficiency = calculateEfficiency(entry.score, maxPossibleScore);
          const profile = getProfileForMember(entry.member.id);
          const isYou = entry.member.id === myMateId;

          return (
            <div
              key={entry.member.id}
              id={`leaderboard-${entry.member.id}`}
              {...openMateProps(() => onSelectMate(entry.member))}
              aria-label={`See ${entry.member.name}'s picks`}
              className={`leaderboard-entry relative flex items-center ${bumps.has(entry.member.id) ? 'score-bump' : ''} ${isYou ? 'is-you' : ''} gap-3 sm:gap-4 p-3 sm:p-4 rounded-lg transition ${
                rank <= 3 && entry.score > 0
                  ? 'bg-gradient-to-r from-yellow-50 to-primary-50 border border-yellow-300'
                  : 'bg-gray-50'
              } cursor-pointer hover:shadow-md`}
            >
              <div className="rank-badge-wrap flex flex-col items-center gap-0.5">
                <RankAvatar member={entry.member} rank={entry.score === 0 ? null : rank} className="rank-badge w-12 h-12 sm:w-14 sm:h-14 text-lg sm:text-xl" />
                <RankMove move={moves.get(entry.member.id)} />
              </div>
              <div className="member-info flex-1 min-w-0">
                <div className="member-name-row flex items-center gap-2 flex-wrap">
                  <div className="member-name font-bold text-sm sm:text-lg text-gray-900">{entry.member.name}</div>
                  {isYou && <span className="you-tag">You</span>}
                  {profile && profile.label && (
                    <span className="member-label bg-gradient-to-r from-primary-400 to-secondary-400 text-white text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full whitespace-nowrap">
                      {profile.label}
                    </span>
                  )}
                </div>
                <div className="member-stats text-xs sm:text-sm text-gray-600">
                  {matchCount} of {entry.member.votes.length} picks in
                </div>
                <WinnerPickBadge
                  member={entry.member}
                  songs={songs}
                  countdownResults={countdownResults}
                  hottest200Results={hottest200Results}
                  className="mt-1"
                />
                {maxPossibleScore > 0 && (
                  <div className="efficiency-bar-container mt-1" title="Share of the points handed out so far">
                    <div className="efficiency-bar-wrapper flex items-center gap-2">
                      <div className="efficiency-bar flex-1 bg-gray-200 rounded-full h-2 overflow-hidden">
                        <div
                          className="efficiency-bar-fill bg-gradient-to-r from-green-400 to-blue-500 h-full transition-all"
                          style={{ width: `${efficiency}%` }}
                        />
                      </div>
                      <span className="efficiency-percentage text-xs font-semibold text-gray-600 w-12">
                        {efficiency}%
                      </span>
                    </div>
                  </div>
                )}
              </div>
              <div className="member-score text-right">
                <div className="score-value text-2xl sm:text-3xl font-black text-primary-600">
                  {entry.score}
                </div>
                <div className="score-unit text-xs text-gray-500">pts</div>
                {bumps.has(entry.member.id) && (
                  <div key={bumpId} className="score-delta">+{bumps.get(entry.member.id)}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
