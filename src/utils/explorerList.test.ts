import { describe, expect, it } from 'vitest';
import { addSongs, bringIn, cutSongs, holdLocks, listAsText, mergeChoices, moveSong, removeSong, toggleLock, uncutSongs, voteChanges } from './explorerList';

const list = { songs: ['a', 'b', 'c', 'd'], cut: ['x', 'y'] };

describe('explorer list', () => {
  it('adds to the bottom once each, and brings cut songs back', () => {
    expect(addSongs(list, ['x', 'b', 'e', 'e'])).toEqual({ songs: ['a', 'b', 'c', 'd', 'x', 'e'], cut: ['y'] });
    expect(addSongs(list, ['a'])).toBe(list);
  });

  it('removes without rejecting', () => {
    expect(removeSong(list, 'b')).toEqual({ songs: ['a', 'c', 'd'], cut: ['x', 'y'] });
  });

  it('rejects to the top of the pile, but never songs in the list', () => {
    const cut = cutSongs(list, ['z', 'b', 'y']);
    expect(cut).toEqual({ songs: list.songs, cut: ['z', 'y', 'x'] });
    expect(uncutSongs(cut, ['z', 'y'])).toEqual({ songs: list.songs, cut: ['x'] });
    expect(cutSongs(list, ['b'])).toBe(list);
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

describe('copying to and from a mate', () => {
  const list = { songs: ['a', 'b', 'c'], cut: ['x', 'y'] };
  it('brings picks in at the bottom, the top or instead, without doubling up', () => {
    expect(bringIn(list, ['c', 'x', 'd'], 'bottom')).toEqual({ songs: ['a', 'b', 'c', 'x', 'd'], cut: ['y'] });
    expect(bringIn(list, ['c', 'x', 'd'], 'top')).toEqual({ songs: ['c', 'x', 'd', 'a', 'b'], cut: ['y'] });
    expect(bringIn(list, ['c', 'x', 'd'], 'replace')).toEqual({ songs: ['c', 'x', 'd'], cut: ['y'] });
  });
  it('hands back the same list when nothing changes', () => {
    expect(bringIn(list, ['b'], 'bottom')).toBe(list);
    expect(bringIn(list, ['a', 'b'], 'top')).toBe(list);
    expect(bringIn(list, ['a', 'b', 'c'], 'replace')).toBe(list);
  });
  it('fills only the empty spots when adding to picks', () => {
    const votes = ['1', '2', '3', '4', '5', '6', '7', '8'];
    expect(mergeChoices(['1', 'a', 'b', 'c'], votes)).toEqual({ choices: [...votes, 'a', 'b', 'c'], start: [...votes, 'a', 'b'] });
    const full = [...votes, '9', '10'];
    expect(mergeChoices(['a'], full)).toEqual({ choices: [...full, 'a'], start: full });
  });
});

describe('locked songs', () => {
  const list = { songs: ['a', 'b', 'c', 'd', 'e'], cut: [], locked: ['c'] };
  const after = (next: typeof list) => holdLocks(list, next).songs.join('');
  it('stay at their number while the rest move around them', () => {
    expect(after(moveSong(list, 'e', 1) as typeof list)).toBe('eacbd');
    expect(after(moveSong(list, 'a', 3) as typeof list)).toBe('bacde');
    expect(after(removeSong(list, 'a') as typeof list)).toBe('bdce');
    expect(after(bringIn(list, ['x', 'y'], 'top') as typeof list)).toBe('xycabde');
  });
  it('only move up when the list gets too short', () => {
    expect(holdLocks({ ...list, locked: ['e'] }, removeSong({ ...list, locked: ['e'] }, 'a')).songs).toEqual(['b', 'c', 'd', 'e']);
  });
  it('lock, unlock, and go with their song', () => {
    expect(toggleLock(list, 'a').locked).toEqual(['c', 'a']);
    expect(toggleLock(list, 'c').locked).toEqual([]);
    expect(holdLocks(list, removeSong(list, 'c'))).toEqual({ songs: ['a', 'b', 'd', 'e'], cut: [], locked: [] });
  });
});
