import { describe, expect, it } from 'vitest';
import type { CountdownResult, FamilyMember } from '../types';
import { splitSongTitle } from './songTitle';
import { standingsQuip, zeroScorersLine } from './standingsQuip';

const entry = (name: string, score: number, picks = 10) => ({
  score,
  member: { id: name, name, votes: Array.from({ length: picks }, (_, i) => ({ songId: `s${i}`, rank: i + 1 })) } as FamilyMember,
});
const at = (position: number): CountdownResult[] => [{ songId: `r${position}`, position }];

describe('standings quip', () => {
  const board = [entry('Ann', 90), entry('Bob', 40), entry('Cat', 0), entry('Dee', 0, 0)];

  it('names everyone on zero once the #1 is in, and not before', () => {
    const final = standingsQuip(board, at(1), []);
    expect(final).toContain('Ann is the Fairest 100 Champion');
    expect(final).toMatch(/Cat collects the Wooden Spoon! Not a single point to show for it\. Dee never picked a song, so no points there either\.$/);
    expect(standingsQuip(board, at(2), [])).not.toContain('Dee');
  });

  it('adds them after a tie, a lone scorer and at #101', () => {
    expect(standingsQuip([entry('Ann', 9), entry('Bob', 9), entry('Cat', 0)], at(1), [])).toMatch(/Cat finished with a big fat zero\.$/);
    expect(standingsQuip([entry('Ann', 9), entry('Dee', 0, 0)], at(1), [])).toMatch(/Dee never picked a song, so no points there\.$/);
    expect(standingsQuip(board, at(1), at(101))).toContain('Dee never picked');
    expect(standingsQuip(board, at(1), at(150))).toBe('');
  });

  it('says nothing extra when everyone or nobody scored', () => {
    expect(zeroScorersLine([entry('Ann', 9)])).toBe('');
    expect(standingsQuip([entry('Ann', 0), entry('Bob', 0)], at(1), [])).not.toContain('Ann');
  });

  it('shortens a long list of names', () => {
    expect(zeroScorersLine(['A', 'B', 'C', 'D', 'E'].map((n) => entry(n, 0)))).toBe('A, B, C and 2 others finished with a big fat zero.');
  });
});

describe('song title', () => {
  it('moves square brackets at the end to a second line', () => {
    expect(splitSongTitle('Birds [Ft. Clouds] [Remix]')).toEqual({ main: 'Birds', extra: 'Ft. Clouds · Remix' });
    for (const title of ['Lucky[Hymn]', 'ICY (TAKE IT OFF)', '[Intro]']) expect(splitSongTitle(title)).toEqual({ main: title, extra: '' });
  });
});
