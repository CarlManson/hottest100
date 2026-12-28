import React, { useMemo, useState } from 'react';
import type { FamilyMember, Song } from '../types';
import { SongArtwork } from './SongArtwork';
import { SongRowText } from './SongRowText';
import { Icon } from './icons/Icon';

/** A song needs this many mates' picks to count as a crowd favourite */
export const MIN_CROWD_PICKS = 2;

interface MostPickedSongsProps {
  songs: Song[];
  familyMembers: FamilyMember[];
  limit?: number;
  /** During the countdown: where each song landed (song id → position), shown in place of the pick count's label */
  positions?: Map<string, number>;
  /** Both countdowns are over: a song with no position missed out */
  allDone?: boolean;
}

export const MostPickedSongs: React.FC<MostPickedSongsProps> = ({ songs, familyMembers, limit = 10, positions, allDone = false }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const ranked = useMemo(() => {
    const pickers = new Map<string, string[]>();
    for (const member of familyMembers) {
      for (const vote of member.votes) {
        const names = pickers.get(vote.songId) ?? [];
        names.push(member.name);
        pickers.set(vote.songId, names);
      }
    }
    return [...pickers.entries()]
      .map(([songId, names]) => ({ song: songs.find(s => s.id === songId), names }))
      .filter((entry): entry is { song: Song; names: string[] } => !!entry.song && entry.names.length >= MIN_CROWD_PICKS)
      .sort((a, b) => b.names.length - a.names.length || a.song.title.localeCompare(b.song.title))
      .slice(0, limit);
  }, [songs, familyMembers, limit]);

  // Hidden until at least one song is shared by two or more mates
  if (ranked.length === 0) return null;

  const memberCount = familyMembers.length;

  return (
    <div className="bg-white rounded-xl shadow-xl p-4 sm:p-6 border-2 border-primary-200 mt-6">
      <h3 className="text-xl sm:text-2xl font-bold mb-1 text-gray-800"><Icon name="fire" /> Crowd Favourites</h3>
      <p className="text-xs sm:text-sm text-gray-600 mb-4">
        {positions ? 'The group\'s most picked songs, and where they landed' : 'Songs picked by two or more people in the group'}
      </p>
      <div className={`grid grid-cols-1 ${positions ? '' : 'lg:grid-cols-2'} gap-2`}>
        {ranked.map(({ song, names }, index) => (
          <div key={song.id} className="song-row flex items-center gap-3 p-2 sm:p-3 rounded-lg bg-gray-50">
            <div className="font-black text-primary-500 w-6 text-center flex-shrink-0">{index + 1}</div>
            <SongArtwork song={song} className="w-10 h-10 rounded" />
            <SongRowText
              song={song}
              note={names.join(', ')}
              open={openId === song.id}
              onToggle={() => setOpenId(openId === song.id ? null : song.id)}
              titleClassName="font-semibold text-xs sm:text-sm"
              artistClassName="text-[10px] sm:text-xs text-gray-600"
            />
            <div className="text-right flex-shrink-0">
              <div className="font-bold text-sm sm:text-base text-gray-800">{names.length}</div>
              {positions ? (
                positions.has(song.id)
                  ? <div className="crowd-fav-landed text-[10px] font-bold" style={{ '--current-song': positions.get(song.id) } as React.CSSProperties}>#{positions.get(song.id)}</div>
                  : <div className="text-[10px] text-gray-500">{allDone ? 'missed out' : 'to come'}</div>
              ) : (
                <div className="text-[10px] text-gray-500">of {memberCount}</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
