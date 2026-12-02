import { describe, expect, it } from 'vitest';
import { findSongLookalikes } from './songDuplicates';
import type { Song } from '../types';

const song = (id: string, artist: string, title: string): Song => ({ id, artist, title });
const catalogue = [
  song('beyonce', 'Beyoncé', 'Texas Hold ’Em'),
  song('man', 'Olivia Dean', 'Man I Need'),
  song('smooth', 'Ben Gerrans', 'SMOOTH'),
  song('smooth2', 'Someone Else', 'Smooth Operator'),
];

describe('findSongLookalikes', () => {
  it('flags the same song typed differently as exact', () => {
    const [first] = findSongLookalikes('texas hold em', 'beyonce', catalogue);
    expect(first.song.id).toBe('beyonce');
    expect(first.exact).toBe(true);
  });

  it('shows close titles before an artist is typed, never as exact', () => {
    const found = findSongLookalikes('Smooth', '', catalogue);
    expect(found.map((f) => f.song.id)).toContain('smooth');
    expect(found.every((f) => !f.exact)).toBe(true);
  });

  it('same title by a different artist is shown but not exact', () => {
    const found = findSongLookalikes('Smooth', 'Totally Different Band', catalogue);
    expect(found[0].song.id).toBe('smooth');
    expect(found[0].exact).toBe(false);
  });

  it('finds nothing for a new song', () => {
    expect(findSongLookalikes('Brand New Tune', 'Nobody', catalogue)).toEqual([]);
  });
});
