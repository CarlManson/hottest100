import React, { useEffect, useMemo } from 'react';
import type { FamilyMember } from '../types';
import { useApp } from '../context/AppContext';
import { SongArtwork } from './SongArtwork';
import { ShareTop10Button } from './ShareTop10Button';
import { MateAvatar } from './MateAvatar';
import { Icon } from './icons/Icon';
import type { Song } from '../types';
import { getWinnerPickStatus, pickScored, type WinnerPickStatus } from '../utils/winnerPick';
import { winnerPickPoints } from '../utils/scoring';

interface PickRowProps {
  song: Song;
  /** Rank number, or the crown for the winner tip */
  lead: React.ReactNode;
  position?: number;
  /** Winner tip only: how the tip is going */
  tone?: WinnerPickStatus;
  /** Bonus points earned by the winner tip */
  points?: number;
}

/** One song in a mate's list: rank (or crown), album art, title, artist, and where it landed */
const PickRow: React.FC<PickRowProps> = ({ song, lead, position, tone, points }) => {
  const isTip = tone !== undefined;
  const scored = isTip ? points !== undefined : position !== undefined;
  const out = tone === 'out';
  const look = scored
    ? 'is-in bg-green-50 border-2 border-green-500'
    : isTip && !out
    ? 'is-tip bg-yellow-50 border-2 border-yellow-300'
    : 'bg-gray-50';
  return (
    <li className={`profile-pick-item ${isTip ? `profile-pick-item--tip winner-pick-${tone}` : ''} flex items-center gap-2 sm:gap-3 p-2 sm:p-3 rounded-lg ${look}`}>
      <span className={`profile-pick-rank w-5 text-right text-xs sm:text-sm font-bold flex-shrink-0 ${isTip ? 'text-yellow-500' : 'text-gray-400'}`}>{lead}</span>
      <SongArtwork song={song} className="profile-pick-thumbnail w-10 h-10 sm:w-12 sm:h-12 rounded" />
      <div className="profile-pick-info flex-1 min-w-0">
        <div className={`profile-pick-title font-semibold text-xs sm:text-sm truncate ${out ? 'line-through text-gray-400' : ''}`}>{song.title}</div>
        <div className="profile-pick-artist-row text-[10px] sm:text-xs text-gray-600 flex items-center gap-1">
          <span className="profile-pick-artist truncate">{song.artist}</span>
          {song.isAustralian && (
            <span className="profile-pick-australian-badge bg-primary-500 text-white text-[10px] sm:text-xs font-bold px-1 sm:px-1.5 py-0.5 rounded flex-shrink-0">
              AUS
            </span>
          )}
        </div>
      </div>
      {position && (
        <div className={`profile-pick-position font-bold text-sm sm:text-lg flex-shrink-0 text-right ${scored ? 'text-green-600' : 'text-gray-400'}`}>
          #{position}
          {points !== undefined && <div className="profile-pick-bonus text-[10px] sm:text-xs">+{points} bonus</div>}
        </div>
      )}
    </li>
  );
};

interface ProfileModalProps {
  member: FamilyMember;
  onClose: () => void;
}

/**
 * A mate's picks and their AI write-up (nickname + music taste), opened by tapping a mate on Home.
 * Opens for every mate, with or without an AI profile or picks.
 */
export const ProfileModal: React.FC<ProfileModalProps> = ({ member: initialMember, onClose }) => {
  const { familyMembers, songs, countdownResults, hottest200Results, getProfileForMember, winnerPickAvailable } = useApp();
  // Follow live changes (new picks, a fresh profile) while the box is open
  const member = familyMembers.find((m) => m.id === initialMember.id) ?? initialMember;
  const profile = getProfileForMember(member.id);
  const positions = useMemo(
    () => new Map([...countdownResults, ...hottest200Results].map((r) => [r.songId, r.position])),
    [countdownResults, hottest200Results],
  );
  const picks = [...member.votes].sort((a, b) => a.rank - b.rank);
  const tipSong = member.winnerSongId ? songs.find((s) => s.id === member.winnerSongId) : undefined;
  const tipPosition = tipSong ? positions.get(tipSong.id) : undefined;
  const tipStatus = getWinnerPickStatus(member.winnerSongId, countdownResults, hottest200Results);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="profile-modal-overlay fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={() => onClose()}
    >
      <div
        className="profile-modal bg-white rounded-lg shadow-xl max-w-2xl w-full p-4 sm:p-6 max-h-[85vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="profile-modal-header flex items-start justify-between gap-3 mb-4">
          <div className="profile-modal-who flex items-center gap-3 min-w-0">
            <MateAvatar member={member} className="profile-modal-avatar" />
            <div className="min-w-0">
              <h3 id="profile-modal-title" className="profile-modal-title text-lg sm:text-xl font-bold truncate">
                {member.name}
              </h3>
              {profile?.label && (
                <span className="profile-modal-label member-label bg-gradient-to-r from-primary-400 to-secondary-400 text-white text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap">
                  {profile.label}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose()}
            className="profile-modal-close text-gray-500 hover:text-gray-700 text-2xl leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {profile?.musicTasteDescription ? (
          <p className="profile-description text-sm sm:text-base text-gray-700 leading-relaxed mb-5">
            {profile.musicTasteDescription}
          </p>
        ) : (
          <p className="profile-description-empty text-sm text-gray-500 italic mb-5">
            No AI write-up for {member.name} yet.
          </p>
        )}

        <div className="profile-picks">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h4 className="profile-picks-title text-base sm:text-lg font-bold text-gray-800">
              {picks.length > 0 ? `Their top ${picks.length}` : 'Their picks'}
            </h4>
            {picks.length > 0 && <ShareTop10Button member={member} />}
          </div>
          {picks.length === 0 ? (
            <p className="profile-picks-empty text-sm text-gray-500 italic">No picks yet.</p>
          ) : (
            <ol className="profile-picks-grid grid grid-cols-1 md:grid-cols-2 gap-1.5 sm:gap-2">
              {picks.map((vote) => {
                const song = songs.find((s) => s.id === vote.songId);
                return song ? <PickRow key={vote.songId} song={song} lead={vote.rank} position={positions.get(vote.songId)} /> : null;
              })}
            </ol>
          )}

          {winnerPickAvailable && tipSong && (
            <div className="profile-winner-pick mt-4">
              <h4 className="profile-picks-title text-base sm:text-lg font-bold text-gray-800 mb-3">Tipped to win</h4>
              <ol className="profile-picks-grid grid grid-cols-1 md:grid-cols-2 gap-1.5 sm:gap-2">
                <PickRow
                  song={tipSong}
                  lead={<Icon name="crown" title="Tipped to win" />}
                  position={tipPosition}
                  tone={tipStatus}
                  points={pickScored(tipStatus) ? winnerPickPoints(tipPosition) : undefined}
                />
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
