import React from 'react';
import type { MemberProfile } from '../types';
import { useApp } from '../context/AppContext';
import { LazyImage } from './LazyImage';
import { ShareTop10Button } from './ShareTop10Button';

interface ProfileModalProps {
  profile: MemberProfile;
  onClose: () => void;
}

/** A mate's AI music taste profile and their picks, opened from the Home leaderboard */
export const ProfileModal: React.FC<ProfileModalProps> = ({ profile, onClose }) => {
  const { familyMembers, songs, countdownResults, hottest200Results } = useApp();
  return (
    <div
      className="profile-modal-overlay fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={() => onClose()}
    >
      <div
        className="profile-modal bg-white rounded-lg shadow-xl max-w-2xl w-full p-4 sm:p-6 max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="profile-modal-header flex items-center justify-between mb-4">
          <h3 className="profile-modal-title text-lg sm:text-xl font-bold">
            {familyMembers.find(m => m.id === profile.familyMemberId)?.name}'s Music Taste
          </h3>
          <button
            onClick={() => onClose()}
            className="profile-modal-close text-gray-500 hover:text-gray-700 text-2xl"
          >
            ×
          </button>
        </div>

        {profile.musicTasteDescription ? (
          <p className="profile-description text-sm sm:text-base text-gray-700 leading-relaxed mb-6">
            {profile.musicTasteDescription}
          </p>
        ) : (
          <p className="profile-description-empty text-sm text-gray-500 italic mb-6">No music taste profile generated yet</p>
        )}

        {/* Member's Picks */}
        {(() => {
          const member = familyMembers.find(m => m.id === profile.familyMemberId);
          if (!member || member.votes.length === 0) return null;

          return (
            <div className="profile-picks">
              <div className="flex items-center justify-between gap-3 mb-3">
                  <h4 className="profile-picks-title text-base sm:text-lg font-bold text-gray-800">Their Picks</h4>
                  <ShareTop10Button member={member} />
                </div>
              <div className="profile-picks-grid grid grid-cols-1 md:grid-cols-2 gap-1.5 sm:gap-2">
                {member.votes.map((vote) => {
                  const song = songs.find((s) => s.id === vote.songId);
                  if (!song) return null;

                  // Check if song is in countdown
                  const countdownEntry = [...countdownResults, ...hottest200Results].find(
                    r => r.songId === vote.songId
                  );
                  const isMatched = !!countdownEntry;

                  return (
                    <div
                      key={vote.songId}
                      className={`profile-pick-item flex items-center gap-2 sm:gap-3 p-2 sm:p-3 rounded-lg ${
                        isMatched
                          ? 'bg-green-50 border-2 border-green-500'
                          : 'bg-gray-50'
                      }`}
                    >
                      {song.thumbnail && (
                        <LazyImage
                          src={song.thumbnail}
                          alt={`${song.title} artwork`}
                          className="profile-pick-thumbnail w-10 h-10 sm:w-12 sm:h-12 rounded object-cover flex-shrink-0"
                        />
                      )}
                      <div className="profile-pick-info flex-1 min-w-0">
                        <div className="profile-pick-title font-semibold text-xs sm:text-sm truncate">{song.title}</div>
                        <div className="profile-pick-artist-row text-[10px] sm:text-xs text-gray-600 flex items-center gap-1">
                          <span className="profile-pick-artist truncate">{song.artist}</span>
                          {song.isAustralian && (
                            <span className="profile-pick-australian-badge bg-primary-500 text-white text-[10px] sm:text-xs font-bold px-1 sm:px-1.5 py-0.5 rounded flex-shrink-0">
                              AUS
                            </span>
                          )}
                        </div>
                      </div>
                      {countdownEntry && (
                        <div className="profile-pick-position font-bold text-green-600 text-sm sm:text-lg flex-shrink-0">
                          #{countdownEntry.position}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
