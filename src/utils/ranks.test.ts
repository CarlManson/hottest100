import { describe, expect, it } from 'vitest';
import { latestResult, ordinal, rankMap, rankMovesSinceLastSong } from './ranks';
import type { FamilyMember } from '../types';

const member = (id: string, songs: string[]): FamilyMember => ({
  id,
  name: id,
  votes: songs.map((songId, i) => ({ songId, rank: i + 1 })),
});

describe('rankMap', () => {
  it('shares a rank on a tie and skips the next one', () => {
    const ranks = rankMap([
      { member: { id: 'a' }, score: 10 },
      { member: { id: 'b' }, score: 5 },
      { member: { id: 'c' }, score: 5 },
      { member: { id: 'd' }, score: 1 },
    ]);
    expect([...ranks.values()]).toEqual([1, 2, 2, 4]);
  });
});

describe('latestResult', () => {
  it('is the highest spot so far, from the Hottest 200 once it has started', () => {
    const h100 = [{ songId: 'x', position: 50 }, { songId: 'y', position: 49 }];
    expect(latestResult(h100, [])?.songId).toBe('y');
    expect(latestResult(h100, [{ songId: 'z', position: 150 }])?.songId).toBe('z');
    expect(latestResult([], [])).toBeUndefined();
  });
});

describe('rankMovesSinceLastSong', () => {
  it('shows who passed whom with the latest song', () => {
    const members = [member('a', ['s1']), member('b', ['s2'])];
    // s1 at #60 put a ahead; s2 at #40 (the latest) puts b ahead
    const moves = rankMovesSinceLastSong(members, [
      { songId: 's1', position: 60 },
      { songId: 's2', position: 40 },
    ], []);
    expect(moves.get('b')).toBe(1);
    expect(moves.get('a')).toBe(-1);
  });

  it('leaves out mates still on zero', () => {
    const members = [member('a', ['s1']), member('b', ['nope']), member('c', ['nope2'])];
    const moves = rankMovesSinceLastSong(members, [{ songId: 's1', position: 90 }], []);
    expect(moves.get('a')).toBeUndefined(); // tied first on 0 before, first after: no move
    expect(moves.has('b')).toBe(false);
  });
});

describe('ordinal', () => {
  it('handles the teens', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st']);
  });
});
