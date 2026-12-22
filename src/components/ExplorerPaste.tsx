import React, { useState } from 'react';
import type { Song } from '../types';
import { MAX_PASTE_LINES, matchPastedSongs, type PasteResult } from '../utils/pasteSongs';
import { ExplorerSheet } from './ExplorerSheet';
import { SongArtwork } from './SongArtwork';
import { Icon } from './icons/Icon';

interface Props {
  songs: Song[];
  /** Song ids already in the list */
  have: string[];
  onAdd: (ids: string[]) => void;
  onClose: () => void;
}

/** Brings in songs someone has already chosen elsewhere. Shows what it found before adding anything. */
export const ExplorerPaste: React.FC<Props> = ({ songs, have, onAdd, onClose }) => {
  const [text, setText] = useState('');
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<PasteResult | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());

  const search = async () => {
    setSearching(true);
    // Only fetched when someone pastes a Spotify link; without it, links just come back as not found
    const tracks: Record<string, string> = /spotify/i.test(text)
      ? await import('../data/spotifyTracks.json').then((m) => m.default as Record<string, string>).catch(() => ({}))
      : {};
    const found = matchPastedSongs(text, songs, tracks);
    setResult(found);
    setTicked(new Set(found.matches.filter((m) => !m.unsure && !have.includes(m.song.id)).map((m) => m.song.id)));
    setSearching(false);
  };

  const toggle = (id: string) => setTicked((old) => {
    const next = new Set(old);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const add = () => {
    if (!result) return;
    // In the order they were pasted
    onAdd(result.matches.map((m) => m.song.id).filter((id) => ticked.has(id)));
    onClose();
  };

  return (
    <ExplorerSheet title="Paste a list" onClose={onClose}>
      {!result ? (
        <form onSubmit={(e) => { e.preventDefault(); void search(); }}>
          <label className="explorer-paste-hint" htmlFor="explorer-paste-text">
            One song per line, like <strong>Artist - Title</strong>. Song links copied from Spotify work too, and so does text copied from your list on triple j's site.
          </label>
          <textarea
            id="explorer-paste-text"
            className="explorer-paste-text"
            rows={9}
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
          />
          {text.split('\n').length > MAX_PASTE_LINES && <p className="explorer-paste-warning">Only the first {MAX_PASTE_LINES} lines are read.</p>}
          <button type="submit" className="explorer-cta" disabled={!text.trim() || searching}>
            {searching ? 'Looking…' : 'Find these songs'}
          </button>
        </form>
      ) : (
        <>
          <p className="explorer-paste-hint" role="status">
            {result.matches.length === 0
              ? 'None of those matched a song in the list.'
              : `Found ${result.matches.length} ${result.matches.length === 1 ? 'song' : 'songs'}. Untick any you don't want.`}
          </p>
          {result.matches.length > 0 && (
            <ul className="explorer-paste-list">
              {result.matches.map(({ song, unsure, text: pasted }) => {
                const already = have.includes(song.id);
                return (
                  <li key={song.id} className={`explorer-paste-row${unsure && !already ? ' is-unsure' : ''}`}>
                    <SongArtwork song={song} className="w-10 h-10 rounded" />
                    <label className="explorer-paste-label">
                      <span className="explorer-song-text">
                        <span className="explorer-song-title">{song.title}</span>
                        <span className="explorer-song-artist">{song.artist}</span>
                        {already
                          ? <span className="explorer-paste-note">Already in your list</span>
                          : unsure && <span className="explorer-paste-note">Is this the one? You pasted “{pasted}”</span>}
                      </span>
                      <input type="checkbox" checked={already || ticked.has(song.id)} disabled={already} onChange={() => toggle(song.id)} />
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {result.notFound.length > 0 && (
            <details className="explorer-paste-missing" open={result.matches.length === 0}>
              <summary>{result.notFound.length} {result.notFound.length === 1 ? 'line' : 'lines'} didn't match a song</summary>
              <ul>{result.notFound.map((line, i) => <li key={i}>{line}</li>)}</ul>
            </details>
          )}
          <div className="explorer-sheet-actions">
            <button type="button" className="explorer-secondary" onClick={() => setResult(null)}>Back</button>
            <button type="button" className="explorer-cta" disabled={ticked.size === 0} onClick={add}>
              <Icon name="add" /> Add {ticked.size} {ticked.size === 1 ? 'song' : 'songs'}
            </button>
          </div>
        </>
      )}
    </ExplorerSheet>
  );
};
