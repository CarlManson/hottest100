import { describe, expect, it } from 'vitest';
import { addSongs, cutSong, cutSongs, listAsText, moveSong, removeSong, uncutSongs, voteChanges } from './explorerList';

const list = { songs: ['a', 'b', 'c', 'd'], cut: ['x', 'y'] };

describe('explorer list', () => {
  it('adds to the bottom once each, and brings cut songs back', () => {
    expect(addSongs(list, ['x', 'b', 'e', 'e'])).toEqual({ songs: ['a', 'b', 'c', 'd', 'x', 'e'], cut: ['y'] });
    expect(addSongs(list, ['a'])).toBe(list);
  });

  it('cuts to the pile, or removes altogether', () => {
    expect(cutSong(list, 'b')).toEqual({ songs: ['a', 'c', 'd'], cut: ['b', 'x', 'y'] });
    expect(cutSong(list, 'z')).toEqual({ songs: list.songs, cut: ['z', 'x', 'y'] });
    expect(removeSong(list, 'b')).toEqual({ songs: ['a', 'c', 'd'], cut: ['x', 'y'] });
  });

  it('cuts several at once, and takes them back out', () => {
    const cut = cutSongs(list, ['b', 'z']);
    expect(cut).toEqual({ songs: ['a', 'c', 'd'], cut: ['b', 'z', 'x', 'y'] });
    expect(uncutSongs(cut, ['b', 'z'])).toEqual({ songs: ['a', 'c', 'd'], cut: ['x', 'y'] });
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

  it('copies as numbered lines with a gap under number 10', () => {
    const songs = Array.from({ length: 11 }, (_, i) => ({ artist: `A${i + 1}`, title: `T${i + 1}` }));
    const lines = listAsText(songs).split('\n');
    expect([lines[0], lines[9], lines[10], lines[11]]).toEqual(['1. A1 - T1', '10. A10 - T10', '', '11. A11 - T11']);
    expect(listAsText(songs.slice(0, 2))).toBe('1. A1 - T1\n2. A2 - T2');
  });
});
