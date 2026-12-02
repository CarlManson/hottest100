import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getLeaderboard } from '../utils/scoring';
import { membersInGroup } from '../utils/groups';
import type { Archive as ArchiveType } from '../types';
import { Icon } from './icons/Icon';
import { MateAvatar } from './MateAvatar';

export const Archive: React.FC = () => {
  const { archives, loadArchiveData } = useApp();
  const [selectedId, setSelectedId] = useState<string>(archives[0]?.id ?? '');
  // Fetched when a year is picked: archives are big and only this page needs them
  const [loaded, setLoaded] = useState<{ id: string; data: ArchiveType['data'] | null } | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');

  useEffect(() => {
    if (!selectedId && archives[0]) setSelectedId(archives[0].id);
  }, [archives, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    loadArchiveData(selectedId).then((data) => {
      if (!cancelled) setLoaded({ id: selectedId, data });
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  if (archives.length === 0) {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <h1 className="text-3xl font-black text-gray-800 mb-6">Archive</h1>
        <div className="bg-white rounded-lg shadow-md p-8 text-center">
          <p className="text-gray-600">No archived data yet. Complete a countdown and archive it to see past results here!</p>
        </div>
      </div>
    );
  }

  const summary = archives.find(a => a.id === selectedId) ?? null;
  const loading = !loaded || loaded.id !== selectedId;
  const selectedArchive: ArchiveType | null =
    summary && !loading && loaded?.data ? { ...summary, data: loaded.data } : null;

  // Each archive keeps the groups that existed that season
  const archiveGroups = (selectedArchive?.data.groups ?? []).filter(g => g.memberIds.length > 0);
  const selectedGroup = archiveGroups.find(g => g.id === selectedGroupId) ?? null;

  const leaderboard = selectedArchive
    ? getLeaderboard(
        membersInGroup(selectedArchive.data.familyMembers, selectedGroup),
        selectedArchive.data.countdownResults,
        selectedArchive.data.hottest200Results
      )
    : [];

  return (
    <div className="max-w-7xl mx-auto p-6">
      <h1 className="text-3xl font-black text-gray-800 mb-6">Archive</h1>

      {/* Year selector */}
      <div className="mb-6">
        <label className="block text-sm font-bold text-gray-700 mb-2">Select Year:</label>
        <select
          value={selectedId}
          onChange={(e) => {
            setSelectedId(e.target.value);
            setSelectedGroupId('');
          }}
          className="p-3 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none text-lg font-semibold"
        >
          {archives.map(archive => (
            <option key={archive.id} value={archive.id}>
              {archive.year} Hottest 100
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <div className="bg-white rounded-lg shadow-md p-8 text-center text-gray-500" role="status">Loading {summary?.year}…</div>
      )}
      {!loading && !selectedArchive && (
        <div className="bg-white rounded-lg shadow-md p-8 text-center text-gray-600">Couldn't load that year. Check your connection and try again.</div>
      )}

      {selectedArchive && (
        <>
          {/* Leaderboard */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-2xl font-bold text-gray-800">Final Leaderboard</h2>
              {archiveGroups.length > 0 && (
                <select
                  value={selectedGroup?.id || ''}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  aria-label="Show party"
                  className="p-2 border-2 border-gray-200 rounded-lg focus:border-primary-500 focus:outline-none font-semibold"
                >
                  <option value="">All members</option>
                  {archiveGroups.map(group => (
                    <option key={group.id} value={group.id}>
                      {group.emoji ? `${group.emoji} ` : ''}{group.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="space-y-3">
              {leaderboard.map((entry, index) => (
                <div
                  key={entry.member.id}
                  className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border-2 border-gray-200"
                >
                  <div className="flex items-center gap-4">
                    <div className={`
                      text-2xl font-black w-10 h-10 flex items-center justify-center rounded-full
                      ${index === 0 ? 'bg-yellow-400 text-white' : ''}
                      ${index === 1 ? 'bg-gray-300 text-white' : ''}
                      ${index === 2 ? 'bg-amber-600 text-white' : ''}
                      ${index > 2 ? 'bg-gray-100 text-gray-600' : ''}
                    `}>
                      {index + 1}
                    </div>
                    <MateAvatar member={entry.member} size="2.5rem" />
                    <div>
                      <div className="font-bold text-lg">{entry.member.name}</div>
                      <div className="text-sm text-gray-600">
                        {entry.member.votes.length} pick{entry.member.votes.length !== 1 ? 's' : ''}
                        {entry.bonus > 0 && (
                          <span className="ml-2 text-green-700 font-semibold"><Icon name="crown" /> Called the winner +{entry.bonus}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-black text-primary-600">{entry.score}</div>
                    <div className="text-xs text-gray-500">points</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Countdown Results */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Hottest 100 */}
            {selectedArchive.data.countdownResults.length > 0 && (
              <div className="bg-white rounded-lg shadow-md p-6">
                <h2 className="text-2xl font-bold text-gray-800 mb-4">Hottest 100</h2>
                <div className="space-y-2 max-h-[600px] overflow-y-auto">
                  {selectedArchive.data.countdownResults
                    .slice()
                    .sort((a, b) => a.position - b.position)
                    .map((result) => {
                      const song = selectedArchive.data.songs.find(s => s.id === result.songId);
                      if (!song) return null;

                      return (
                        <div key={result.position} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                          <div className="text-xl font-black text-primary-500 w-12 text-center">
                            #{result.position}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold truncate">{song.title}</div>
                            <div className="text-sm text-gray-600 truncate">{song.artist}</div>
                          </div>
                          {song.isAustralian && (
                            <span className="text-sm bg-primary-500 px-2 py-0.5 rounded-full text-white"><Icon name="kangaroo" title="Australian artist" /></span>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Hottest 200 */}
            {selectedArchive.data.hottest200Results.length > 0 && (
              <div className="bg-white rounded-lg shadow-md p-6">
                <h2 className="text-2xl font-bold text-gray-800 mb-4">Hottest 200</h2>
                <div className="space-y-2 max-h-[600px] overflow-y-auto">
                  {selectedArchive.data.hottest200Results
                    .slice()
                    .sort((a, b) => a.position - b.position)
                    .map((result) => {
                      const song = selectedArchive.data.songs.find(s => s.id === result.songId);
                      if (!song) return null;

                      return (
                        <div key={result.position} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                          <div className="text-xl font-black text-secondary-500 w-12 text-center">
                            #{result.position}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold truncate">{song.title}</div>
                            <div className="text-sm text-gray-600 truncate">{song.artist}</div>
                          </div>
                          {song.isAustralian && (
                            <span className="text-sm bg-primary-500 px-2 py-0.5 rounded-full text-white"><Icon name="kangaroo" title="Australian artist" /></span>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
