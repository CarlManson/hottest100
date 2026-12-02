import React, { useState, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { LazyImage } from './LazyImage';
import type { CountdownResult } from '../types';
import { Icon } from './icons/Icon';
import { PreCountdownNotice } from './PreCountdownNotice';
import { TriplejAutoFill } from './TriplejAutoFill';
import { pickersBySong } from '../utils/pickers';
import { HOTTEST_200_LOCKED_MESSAGE, isHottest100Complete } from '../utils/hottest200Lock';

interface UndoAction {
  type: 'add' | 'remove';
  tab: 'hottest100' | 'hottest200';
  result: CountdownResult;
}

export const CountdownEntry: React.FC = () => {
  const { songs, familyMembers, countdownResults, updateCountdownResults, hottest200Results, updateHottest200Results } = useApp();
  const pickers = React.useMemo(() => pickersBySong(familyMembers), [familyMembers]);
  const pickedBy = (songId: string) => pickers.get(songId)?.map((m) => m.name).join(', ');

  // The Hottest 200 tab stays locked until the Hottest 100 is complete, then it's the default
  const hottest200Open = isHottest100Complete(countdownResults);
  const [chosenTab, setActiveTab] = useState<'hottest100' | 'hottest200'>(hottest200Open ? 'hottest200' : 'hottest100');
  const activeTab = hottest200Open ? chosenTab : 'hottest100';
  const [searchTerm, setSearchTerm] = useState('');
  const [resultsSearchTerm, setResultsSearchTerm] = useState('');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [lastAction, setLastAction] = useState<UndoAction | null>(null);

  const currentResults = activeTab === 'hottest100' ? countdownResults : hottest200Results;
  const updateResults = activeTab === 'hottest100' ? updateCountdownResults : updateHottest200Results;

  const minPosition = activeTab === 'hottest100' ? 1 : 101;
  const maxPosition = activeTab === 'hottest100' ? 100 : 200;

  // Get next available position (counting down from max)
  const getNextPosition = () => {
    if (currentResults.length === 0) return maxPosition;
    const occupiedPositions = new Set(currentResults.map(r => r.position));
    for (let pos = maxPosition; pos >= minPosition; pos--) {
      if (!occupiedPositions.has(pos)) {
        return pos;
      }
    }
    return null; // All positions filled
  };

  const handleAddResult = async (songId: string) => {
    if (isUpdating) return; // Prevent multiple simultaneous updates

    const nextPos = getNextPosition();
    if (nextPos === null) {
      alert(`All positions are filled for this countdown`);
      return;
    }

    setIsUpdating(true);
    try {
      const newResult = { songId, position: nextPos };
      const newResults = [...currentResults, newResult];
      newResults.sort((a, b) => a.position - b.position);

      await updateResults(newResults);
      setLastAction({ type: 'add', tab: activeTab, result: newResult });
      setSearchTerm('');
    } catch (error) {
      console.error('Error adding countdown result:', error);
      alert('Failed to add song. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRemoveResult = async (position: number) => {
    if (isUpdating) return; // Prevent multiple simultaneous updates

    const removedResult = currentResults.find((r) => r.position === position);
    if (!removedResult) return;

    setIsUpdating(true);
    try {
      const newResults = currentResults.filter((r) => r.position !== position);
      await updateResults(newResults);
      setLastAction({ type: 'remove', tab: activeTab, result: removedResult });
    } catch (error) {
      console.error('Error removing countdown result:', error);
      alert('Failed to remove song. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleUndo = useCallback(async () => {
    if (!lastAction || isUpdating) return;

    setIsUpdating(true);
    try {
      const targetResults = lastAction.tab === 'hottest100' ? countdownResults : hottest200Results;
      const targetUpdate = lastAction.tab === 'hottest100' ? updateCountdownResults : updateHottest200Results;

      if (lastAction.type === 'add') {
        // Undo add = remove the song
        const newResults = targetResults.filter((r) => r.position !== lastAction.result.position);
        await targetUpdate(newResults);
      } else {
        // Undo remove = add the song back
        const newResults = [...targetResults, lastAction.result];
        newResults.sort((a, b) => a.position - b.position);
        await targetUpdate(newResults);
      }
      setLastAction(null);
    } catch (error) {
      console.error('Error undoing action:', error);
      alert('Failed to undo. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  }, [lastAction, isUpdating, countdownResults, hottest200Results, updateCountdownResults, updateHottest200Results]);

  const handleClearAll = async () => {
    if (isUpdating) return; // Prevent multiple simultaneous updates

    const countdownName = activeTab === 'hottest100' ? 'Hottest 100' : 'Hottest 200';
    const confirmed = window.confirm(
      `Are you sure you want to clear ALL ${currentResults.length} songs from the ${countdownName}? This cannot be undone.`
    );
    if (confirmed) {
      setIsUpdating(true);
      try {
        await updateResults([]);
        setLastAction(null);
      } catch (error) {
        console.error('Error clearing countdown:', error);
        alert('Failed to clear countdown. Please try again.');
      } finally {
        setIsUpdating(false);
      }
    }
  };

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (targetIndex: number) => {
    if (draggedIndex === null || draggedIndex === targetIndex || isUpdating) {
      setDraggedIndex(null);
      return;
    }

    setIsUpdating(true);
    try {
      const sortedResults = [...currentResults].sort((a, b) => a.position - b.position);

      // Preserve the current position values
      const currentPositions = sortedResults.map(r => r.position);

      // Reorder the songs
      const draggedItem = sortedResults[draggedIndex];
      const newSortedResults = sortedResults.filter((_, i) => i !== draggedIndex);
      newSortedResults.splice(targetIndex, 0, draggedItem);

      // Reassign the same position values to the reordered songs
      const updatedResults = newSortedResults.map((result, index) => ({
        ...result,
        position: currentPositions[index]
      }));

      await updateResults(updatedResults);
      setLastAction(null);
    } catch (error) {
      console.error('Error reordering countdown:', error);
      alert('Failed to reorder. Please try again.');
    } finally {
      setDraggedIndex(null);
      setIsUpdating(false);
    }
  };

  const filteredSongs = songs.filter(
    (song) =>
      song.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      song.artist.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Exclude songs that are in either Hottest 100 OR Hottest 200
  const allAssignedSongIds = [
    ...countdownResults.map((r) => r.songId),
    ...hottest200Results.map((r) => r.songId)
  ];
  const availableSongs = filteredSongs.filter((s) => !allAssignedSongIds.includes(s.id));
  const nextPosition = getNextPosition();

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-6">
      <PreCountdownNotice page="The Countdown page" />
      {/* Loading Overlay - blocks all interaction during updates */}
      {isUpdating && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl p-8 max-w-sm mx-4">
            <div className="flex flex-col items-center">
              <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-primary-500 mb-4"></div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">Updating Countdown...</h3>
              <p className="text-sm text-gray-600 text-center">Please wait, do not refresh or navigate away</p>
            </div>
          </div>
        </div>
      )}

      {/* Phones: the last add or remove, with Undo, stays in reach at the bottom of the screen */}
      {lastAction && (() => {
        const song = songs.find(s => s.id === lastAction.result.songId);
        return (
          <div className="countdown-undo-toast lg:hidden fixed bottom-4 inset-x-4 z-40 flex items-center gap-3 rounded-xl bg-gray-900 text-white shadow-2xl px-4 py-3" role="status">
            <span className="flex-1 min-w-0 truncate text-sm">
              {lastAction.type === 'add' ? 'Added' : 'Removed'} #{lastAction.result.position}: <strong>{song?.title ?? 'song'}</strong>
            </span>
            <button
              type="button"
              onClick={handleUndo}
              disabled={isUpdating}
              className="flex-shrink-0 rounded-lg bg-yellow-500 px-4 py-2 text-sm font-bold text-gray-900 disabled:opacity-50"
            >
              <Icon name="undo" /> Undo
            </button>
            <button type="button" onClick={() => setLastAction(null)} className="flex-shrink-0 w-8 h-8 text-white/70" aria-label="Dismiss">
              <Icon name="close" />
            </button>
          </div>
        );
      })()}

      <h2 className="text-xl sm:text-3xl font-bold mb-4 sm:mb-6 hidden sm:block">Countdown Results</h2>

      <div className="bg-white rounded-lg shadow-md p-3 sm:p-6 mb-4 sm:mb-6">
        <div className="flex gap-2 mb-4 sm:mb-6">
          <button
            onClick={() => !isUpdating && setActiveTab('hottest100')}
            disabled={isUpdating}
            className={`flex-1 py-2 sm:py-3 px-2 rounded-lg font-semibold transition text-xs sm:text-base ${
              activeTab === 'hottest100'
                ? 'bg-blue-600 text-white'
                : isUpdating
                ? 'bg-gray-200 cursor-not-allowed opacity-50'
                : 'bg-gray-200 hover:bg-gray-300'
            }`}
          >
            <span className="hidden sm:inline">Hottest 100 ({countdownResults.length}/100)</span>
            <span className="sm:hidden">100 ({countdownResults.length}/100)</span>
          </button>
          <button
            onClick={() => !isUpdating && hottest200Open && setActiveTab('hottest200')}
            disabled={isUpdating || !hottest200Open}
            title={hottest200Open ? undefined : HOTTEST_200_LOCKED_MESSAGE}
            className={`countdown-tab-200 flex-1 py-2 sm:py-3 px-2 rounded-lg font-semibold transition text-xs sm:text-base ${
              activeTab === 'hottest200'
                ? 'bg-purple-600 text-white'
                : isUpdating || !hottest200Open
                ? 'bg-gray-200 cursor-not-allowed opacity-50'
                : 'bg-gray-200 hover:bg-gray-300'
            }`}
          >
            {hottest200Open ? (
              <>
                <span className="hidden sm:inline">Hottest 200 (101-200) ({hottest200Results.length}/100)</span>
                <span className="sm:hidden">200 ({hottest200Results.length}/100)</span>
              </>
            ) : (
              <>
                <Icon name="lock" /> <span className="hidden sm:inline">Hottest 200 (locked)</span>
                <span className="sm:hidden">200 (locked)</span>
              </>
            )}
          </button>
        </div>
        {!hottest200Open && (
          <p className="countdown-200-locked mb-4 text-xs sm:text-sm text-gray-600">
            <Icon name="lock" /> {HOTTEST_200_LOCKED_MESSAGE} {100 - countdownResults.length} to go.
          </p>
        )}

        <TriplejAutoFill activeTab={activeTab} disabled={isUpdating} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <div>
            <h3 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Add Song</h3>
            <p className="text-xs sm:text-sm text-gray-600 mb-3 sm:mb-4">
              Tap + next to a song to add it at the next spot, counting down from {maxPosition} to {minPosition}.
            </p>
            {getNextPosition() !== null && (
              <p className="countdown-next-spot mb-3 sm:mb-4 text-sm font-semibold text-gray-800">
                Next up: <span className="text-primary-600 text-lg font-black">#{getNextPosition()}</span>
              </p>
            )}

            <div className="mb-3 sm:mb-4">
              <label className="block text-xs sm:text-sm font-medium mb-2">Search Song</label>
              <input
                type="search"
                enterKeyHint="search"
                placeholder="Search title or artist..."
                className="w-full p-3 border border-gray-300 rounded-lg text-base"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                disabled={isUpdating}
              />
            </div>

            {/* Scrolls inside its own box; only the + button adds, so scrolling can't add a song by mistake */}
            <div className="add-song-list max-h-[60vh] lg:max-h-96 overflow-y-auto overscroll-contain space-y-1.5 sm:space-y-2">
              {availableSongs.length === 0 ? (
                <p className="text-gray-500 text-xs sm:text-sm">
                  {songs.length === 0
                    ? 'No songs in the catalogue yet. Add them in Settings → Songs.'
                    : searchTerm
                      ? 'No songs match your search'
                      : 'Every song in the catalogue is already in the countdown'}
                </p>
              ) : (
                availableSongs.map((song) => (
                  <div
                    key={song.id}
                    className={`add-song-item flex items-center gap-2 sm:gap-3 p-3 min-h-12 bg-gray-50 rounded-lg transition ${
                      isUpdating ? 'opacity-50' : ''
                    }`}
                  >
                    {song.thumbnail && (
                      <LazyImage
                        src={song.thumbnail}
                        alt={`${song.title} artwork`}
                        className="w-10 h-10 sm:w-12 sm:h-12 rounded object-cover flex-shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-xs sm:text-sm truncate">{song.title}</div>
                      <div className="text-[10px] sm:text-xs text-gray-600 flex items-center gap-1">
                        <span className="truncate">{song.artist}</span>
                        {song.isAustralian && (
                          <span className="bg-primary-500 text-white text-[10px] sm:text-xs font-bold px-1 sm:px-1.5 py-0.5 rounded flex-shrink-0">
                            AUS
                          </span>
                        )}
                      </div>
                      {pickedBy(song.id) && (
                        <div className="song-picked-by text-[10px] sm:text-xs text-primary-600 font-medium">Picked by {pickedBy(song.id)}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddResult(song.id)}
                      disabled={isUpdating || nextPosition === null}
                      aria-label={nextPosition === null ? `${song.title}: this countdown is full` : `Add ${song.title} at #${nextPosition}`}
                      title={nextPosition === null ? 'This countdown is full' : `Add at #${nextPosition}`}
                      className="song-add-button"
                    >
                      <Icon name="plus" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-gray-900 rounded-lg p-4 sm:p-6">
            <div className="flex items-center justify-between mb-3 sm:mb-4">
              <h3 className="text-lg sm:text-xl font-semibold text-white">
                Current Results ({currentResults.length}/{maxPosition - minPosition + 1})
              </h3>
              <div className="flex items-center gap-2">
                {lastAction && (
                  <button
                    onClick={handleUndo}
                    disabled={isUpdating}
                    className={`hidden lg:inline-block px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg transition text-xs sm:text-sm font-semibold ${
                      isUpdating
                        ? 'bg-gray-400 text-gray-200 cursor-not-allowed'
                        : 'bg-yellow-500 text-white hover:bg-yellow-600'
                    }`}
                    title={`Undo ${lastAction.type === 'add' ? 'add' : 'remove'}`}
                  >
                    <Icon name="undo" /> Undo
                  </button>
                )}
                {currentResults.length > 0 && (
                  <button
                    onClick={handleClearAll}
                    disabled={isUpdating}
                    className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg transition text-xs sm:text-sm font-semibold ${
                      isUpdating
                        ? 'bg-gray-400 text-gray-200 cursor-not-allowed'
                        : 'bg-red-500 text-white hover:bg-red-600'
                    }`}
                  >
                    {isUpdating ? 'Updating...' : 'Clear All'}
                  </button>
                )}
              </div>
            </div>
            {/* Dragging needs a mouse; on a phone, remove and re-add instead */}
            <p className="hidden lg:block text-xs sm:text-sm text-gray-400 mb-2">
              Drag and drop to reorder the countdown
            </p>
            {currentResults.length > 5 && (
              <div className="mb-3">
                <input
                  type="text"
                  placeholder="Filter results..."
                  className="w-full p-2 bg-gray-800 border border-gray-600 rounded-lg text-sm text-white placeholder-gray-500"
                  value={resultsSearchTerm}
                  onChange={(e) => setResultsSearchTerm(e.target.value)}
                  disabled={isUpdating}
                />
                {resultsSearchTerm && (
                  <p className="text-[10px] sm:text-xs text-gray-500 mt-1">Clear the filter to drag and reorder</p>
                )}
              </div>
            )}
            {currentResults.length === 0 ? (
              <p className="text-gray-500 text-xs sm:text-sm">No results entered yet</p>
            ) : (
              <div className="lg:max-h-96 lg:overflow-y-auto space-y-1.5 sm:space-y-2">
                {[...currentResults]
                  .sort((a, b) => a.position - b.position)
                  .filter((result) => {
                    if (!resultsSearchTerm) return true;
                    const song = songs.find((s) => s.id === result.songId);
                    if (!song) return false;
                    const searchLower = resultsSearchTerm.toLowerCase();
                    return (
                      song.title.toLowerCase().includes(searchLower) ||
                      song.artist.toLowerCase().includes(searchLower) ||
                      result.position.toString().includes(resultsSearchTerm)
                    );
                  })
                  .map((result, index) => {
                    const song = songs.find((s) => s.id === result.songId);
                    if (!song) return null;
                    // Drag indexes refer to the full list, so reordering is disabled while filtering
                    const canDrag = !isUpdating && !resultsSearchTerm;
                    return (
                      <div
                        key={result.songId}
                        draggable={canDrag}
                        onDragStart={() => canDrag && handleDragStart(index)}
                        onDragOver={handleDragOver}
                        onDrop={() => canDrag && handleDrop(index)}
                        className={`flex items-center gap-2 sm:gap-3 p-2 sm:p-3 bg-gray-800 rounded-lg transition ${
                          isUpdating
                            ? 'cursor-not-allowed opacity-50'
                            : !canDrag
                            ? 'hover:bg-gray-700'
                            : draggedIndex === index
                            ? 'opacity-50 cursor-move'
                            : 'cursor-move hover:bg-gray-700'
                        }`}
                      >
                        <div className="font-bold text-sm sm:text-lg w-8 sm:w-12 flex-shrink-0 text-primary-400">#{result.position}</div>
                        {song.thumbnail && (
                          <LazyImage
                            src={song.thumbnail}
                            alt={`${song.title} artwork`}
                            className="w-10 h-10 sm:w-12 sm:h-12 rounded object-cover flex-shrink-0"
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-xs sm:text-sm truncate text-white">{song.title}</div>
                          <div className="text-[10px] sm:text-sm text-gray-400 truncate">{song.artist}</div>
                          {pickedBy(song.id) && (
                            <div className="song-picked-by text-[10px] sm:text-xs text-primary-300 font-medium">Picked by {pickedBy(song.id)}</div>
                          )}
                        </div>
                        <button
                          onClick={() => !isUpdating && handleRemoveResult(result.position)}
                          disabled={isUpdating}
                          aria-label={`Remove ${song.title} from #${result.position}`}
                          className={`w-10 h-10 flex items-center justify-center rounded-lg hover:bg-gray-700 text-lg sm:text-xl flex-shrink-0 ${
                            isUpdating
                              ? 'text-gray-600 cursor-not-allowed'
                              : 'text-red-400 hover:text-red-300'
                          }`}
                        >
                          <Icon name="close" />
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
