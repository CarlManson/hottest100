import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { findSongLookalikes } from '../utils/songDuplicates';
import { normalise } from '../utils/triplejMatch';
import { SongArtwork } from './SongArtwork';
import { Icon } from './icons/Icon';

interface PickTarget {
  /** Mate whose top 10 the song goes into */
  name: string;
  pickedIds: string[];
  full: boolean;
  pick: (songId: string) => void;
}

interface Props {
  /** What they searched for, used as the starting title */
  initialTitle?: string;
  /** Set when the picks shown are editable: the added (or found) song goes straight into them */
  pickFor?: PickTarget;
  onClose: () => void;
}

type Done = { title: string; artist: string; alreadyThere: boolean; picked: boolean };

/**
 * "Can't find a song?" popup on Mates & Picks. Anyone signed in can add one song at a time
 * (the add_song database function; bulk import stays in Settings for the Admin).
 * Lookalikes show as you type, so a song that's already in gets picked instead of added twice.
 */
export const AddSongModal: React.FC<Props> = ({ initialTitle = '', pickFor, onClose }) => {
  const { songs, requestSong } = useApp();
  const [title, setTitle] = useState(initialTitle.trim());
  const [artist, setArtist] = useState('');
  const [isAustralian, setIsAustralian] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Done | null>(null);
  const artistRef = useRef<HTMLInputElement>(null);
  // The parent hands a new onClose on every render (live updates re-render it), so keep it in a ref:
  // re-running the effect used to pull focus back to the first box while someone was typing
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    artistRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const artists = useMemo(
    () => Array.from(new Set(songs.map((s) => s.artist))).sort((a, b) => a.localeCompare(b)),
    [songs]
  );
  // Artist typed but no title yet: show what that artist already has in the list
  const artistSongs = useMemo(() => {
    const key = normalise(artist);
    if (key.length < 2 || normalise(title).length >= 2) return [];
    return songs.filter((s) => normalise(s.artist) === key).slice(0, 6);
  }, [artist, title, songs]);
  const lookalikes = useMemo(
    () => (artistSongs.length > 0 ? artistSongs.map((song) => ({ song, exact: false })) : findSongLookalikes(title, artist, songs)),
    [artistSongs, title, artist, songs]
  );
  const exact = lookalikes.find((l) => l.exact);
  const canSubmit = title.trim().length > 0 && artist.trim().length > 0 && !exact && !saving;

  const pickIfRoom = (songId: string) => {
    if (!pickFor || pickFor.pickedIds.includes(songId) || pickFor.full) return false;
    pickFor.pick(songId);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError('');
    try {
      const { id, alreadyThere } = await requestSong(title.trim(), artist.trim(), isAustralian);
      const picked = pickIfRoom(id);
      setDone({ title: title.trim(), artist: artist.trim(), alreadyThere, picked });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the song');
    } finally {
      setSaving(false);
    }
  };

  const startAnother = () => {
    setDone(null);
    setTitle('');
    setArtist('');
    setIsAustralian(false);
    setTimeout(() => artistRef.current?.focus(), 0);
  };

  return (
    <div className="add-song-modal fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-song-title"
        className="add-song-modal-panel bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl p-4 sm:p-6 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 id="add-song-title" className="text-lg sm:text-xl font-bold">Add a missing song</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 flex items-center justify-center rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 text-lg">
            <Icon name="close" />
          </button>
        </div>

        {done ? (
          <div className="add-song-done" role="status" aria-live="polite">
            <div className="flex items-start gap-3 rounded-xl bg-green-50 border border-green-300 p-4">
              <span className="add-song-done-icon flex-shrink-0 w-9 h-9 rounded-full bg-green-500 text-white flex items-center justify-center text-lg"><Icon name="check" /></span>
              <div className="min-w-0">
                <p className="font-bold text-green-900">{done.alreadyThere ? 'Already in the list' : 'Song added'}</p>
                <p className="text-sm text-green-900">
                  <strong>{done.title}</strong> by {done.artist}{' '}
                  {done.alreadyThere ? 'was already in the song list, so it wasn\'t added twice.' : 'is now in the song list for everyone.'}
                  {done.picked && pickFor && <> It's in {pickFor.name}'s top 10 too.</>}
                  {!done.picked && pickFor?.full && <> {pickFor.name}'s top 10 is full, so take one out to pick it.</>}
                  {!done.alreadyThere && !done.picked && <> Added songs nobody picks are removed after a day.</>}
                </p>
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <button type="button" onClick={startAnother} className="flex-1 px-4 py-2.5 rounded-lg border-2 border-primary-500 text-primary-600 font-bold">
                Add another
              </button>
              <button type="button" onClick={onClose} className="flex-1 px-4 py-2.5 rounded-lg bg-gradient-to-r from-primary-500 to-secondary-500 text-white font-bold">
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <p className="text-sm text-gray-600 mb-3">
              Can't find it in the list? Add it here and it's there for everyone{pickFor ? `, and it goes straight into ${pickFor.name}'s picks` : ''}.
            </p>
            <label className="block text-sm font-semibold text-gray-700 mb-1" htmlFor="add-song-artist-input">Artist</label>
            <input
              id="add-song-artist-input"
              ref={artistRef}
              type="text"
              autoComplete="off"
              list="add-song-artists"
              value={artist}
              onChange={(e) => {
                const value = e.target.value;
                setArtist(value);
                // Picked a known artist: copy their Australian tick
                const known = songs.find((s) => normalise(s.artist) === normalise(value));
                if (known) setIsAustralian(!!known.isAustralian);
              }}
              className="w-full p-3 border border-gray-300 rounded-lg mb-3 text-base"
              maxLength={200}
            />
            <datalist id="add-song-artists">
              {artists.map((a) => <option key={a} value={a} />)}
            </datalist>
            <label className="block text-sm font-semibold text-gray-700 mb-1" htmlFor="add-song-title-input">Song title</label>
            <input
              id="add-song-title-input"
              type="text"
              autoComplete="off"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full p-3 border border-gray-300 rounded-lg mb-3 text-base"
              maxLength={200}
            />
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-4 cursor-pointer">
              <input type="checkbox" checked={isAustralian} onChange={(e) => setIsAustralian(e.target.checked)} className="w-5 h-5" />
              Australian artist
            </label>

            {lookalikes.length > 0 && (
              <div className={`add-song-lookalikes rounded-xl p-3 mb-4 border ${exact ? 'bg-amber-50 border-amber-400' : 'bg-gray-50 border-gray-200'}`}>
                <p className="text-sm font-bold text-gray-800 mb-2">
                  {exact
                    ? 'That song is already in the list'
                    : artistSongs.length > 0
                      ? `Already in the list by ${artistSongs[0].artist}`
                      : 'Is it one of these?'}
                </p>
                <div className="space-y-2">
                  {lookalikes.map(({ song, exact: same }) => {
                    const inPicks = !!pickFor?.pickedIds.includes(song.id);
                    return (
                      <div key={song.id} className={`flex items-center gap-2 p-2 rounded-lg bg-white ${same ? 'ring-2 ring-amber-400' : ''}`}>
                        <SongArtwork song={song} className="w-10 h-10 rounded" />
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-sm truncate">{song.title}</div>
                          <div className="text-xs text-gray-600 truncate">{song.artist}</div>
                        </div>
                        {pickFor && (
                          inPicks ? (
                            <span className="text-xs font-bold text-green-700 flex-shrink-0 flex items-center gap-1"><Icon name="check" /> Picked</span>
                          ) : (
                            <button
                              type="button"
                              disabled={pickFor.full}
                              onClick={() => {
                                pickFor.pick(song.id);
                                setDone({ title: song.title, artist: song.artist, alreadyThere: true, picked: true });
                              }}
                              className="flex-shrink-0 px-3 py-1.5 rounded-lg border-2 border-primary-500 text-primary-600 text-xs font-bold disabled:opacity-40"
                            >
                              Pick this
                            </button>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {error && <p className="text-sm text-red-600 mb-3" role="alert">{error}</p>}

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full px-4 py-3 rounded-lg bg-gradient-to-r from-primary-500 to-secondary-500 text-white font-bold disabled:opacity-40 flex items-center justify-center gap-2"
            >
              <Icon name="add" /> {saving ? 'Adding…' : exact ? 'Already in the list' : 'Add song'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
