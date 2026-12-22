import { describe, expect, it } from 'vitest';
import { addSongs, cutSong, moveSong, removeSong, voteChanges } from './explorerList';

const list = { songs: ['a', 'b', 'c', 'd'], cut: ['x', 'y'] };

describe('explorer list', () => {
  it('adds to the bottom once each, and brings cut songs back', () => {
    expect(addSongs(list, ['x', 'b', 'e', 'e'])).toEqual({ songs: ['a', 'b', 'c', 'd', 'x', 'e'], cut: ['y'] });
    expect(addSongs(list, ['a'])).toBe(list);
  });

  it('cuts to the pile, or removes altogether', () => {
    expect(cutSong(list, 'b')).toEqual({ songs: ['a', 'c', 'd'], cut: ['b', 'x', 'y'] });
    expect(removeSong(list, 'b')).toEqual({ songs: ['a', 'c', 'd'], cut: ['x', 'y'] });
  });

  it('moves to a rank, up or down, and stops at the ends', () => {
    expect(moveSong(list, 'd', 1).songs).toEqual(['d', 'a', 'b', 'c']);
    expect(moveSong(list, 'a', 3).songs).toEqual(['b', 'c', 'a', 'd']);
    expect(moveSong(list, 'a', 99).songs).toEqual(['b', 'c', 'd', 'a']);
    expect(moveSong(list, 'c', -4).songs).toEqual(['c', 'a', 'b', 'd']);
    expect(moveSong(list, 'b', 2)).toBe(list);
    expect(moveSong(list, 'nope', 1)).toBe(list);
  });

  it('says what sending the ten changes', () => {
    expect(voteChanges(['a', 'b', 'c'], ['c', 'z'])).toEqual({ goingIn: ['a', 'b'], comingOut: ['z'], staying: ['c'] });
  });
});
