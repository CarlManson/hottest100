import React, { useState } from 'react';
import type { FamilyMember, Song } from '../types';
import { bringIn, picksOf, type BringInWay, type ExplorerList } from '../utils/explorerList';
import { ExplorerMate, ExplorerWays } from './ExplorerMate';
import { ExplorerSheet } from './ExplorerSheet';
import { SongArtwork } from './SongArtwork';

interface Props {
  list: ExplorerList;
  songById: Map<string, Song>;
  /** Mates this login can pick for */
  mates: FamilyMember[];
  startOn?: string;
  onBringIn: (mate: FamilyMember, ids: string[], way: BringInWay) => void;
  onClose: () => void;
}

const songs = (n: number) => `${n} ${n === 1 ? 'song' : 'songs'}`;

/** Copies a mate's picks into My list. Their picks never change, and nothing happens until it's confirmed. */
export const ExplorerBringIn: React.FC<Props> = ({ list, songById, mates, startOn, onBringIn, onClose }) => {
  const [mateId, setMateId] = useState(startOn);
  const [way, setWay] = useState<BringInWay>('bottom');
  const mate = mates.find((m) => m.id === mateId) ?? mates[0];
  if (!mate) return null;

  const picks = picksOf(mate).filter((id) => songById.has(id));
  const fresh = picks.filter((id) => !list.songs.includes(id));
  const leaving = list.songs.filter((id) => !picks.includes(id)).length;
  const next = bringIn(list, picks, way);
  const changes = next !== list;
  const button = way === 'replace' && list.songs.length > 0 ? 'Replace My list' : way === 'top' ? 'Put them at the top' : `Add ${songs(fresh.length)}`;

  return (
    <ExplorerSheet title="Bring in picks" onClose={onClose}>
      <ExplorerMate label="Copy picks from" mates={mates} mate={mate} onChange={setMateId} />
      {picks.length === 0 ? (
        <p className="explorer-paste-hint">{mate.name} has no picks yet.</p>
      ) : (
        <>
          {list.songs.length > 0 && (
            <ExplorerWays<BringInWay>
              label="How to add them to My list"
              value={way}
              onChange={setWay}
              ways={[
                { value: 'bottom', title: 'Add to the bottom', hint: 'Your order stays the same' },
                { value: 'top', title: 'Put them at the top', hint: `They become your top ${picks.length}, and the rest move down` },
                { value: 'replace', title: 'Replace My list', hint: leaving > 0 ? `Your other ${songs(leaving)} ${leaving === 1 ? 'comes' : 'come'} out` : 'Nothing else is in there to lose' },
              ]}
            />
          )}
          <ul className="explorer-brought">
            {picks.map((id) => {
              const song = songById.get(id)!;
              const at = list.songs.indexOf(id);
              return (
                <li key={id}>
                  <SongArtwork song={song} className="w-9 h-9 rounded" />
                  <span className="explorer-song-text">
                    <span className="explorer-song-title">{song.title}</span>
                    <span className="explorer-song-artist">{song.artist}</span>
                  </span>
                  <span className={`explorer-brought-tag${at === -1 ? ' is-new' : ''}`}>{at !== -1 ? `Already #${at + 1}` : list.cut.includes(id) ? 'Was rejected' : 'New'}</span>
                </li>
              );
            })}
          </ul>
          {!changes && <p className="explorer-paste-hint">{way === 'bottom' ? 'All of these are in My list already.' : 'My list is like this already.'}</p>}
        </>
      )}
      <div className="explorer-sheet-actions">
        <button type="button" className="explorer-secondary" onClick={onClose}>Cancel</button>
        <button type="button" className={`explorer-cta${way === 'replace' && leaving > 0 ? ' is-danger' : ''}`} disabled={!changes} onClick={() => onBringIn(mate, picks, way)}>{button}</button>
      </div>
    </ExplorerSheet>
  );
};
