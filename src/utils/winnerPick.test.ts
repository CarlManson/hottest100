import { describe, expect, it } from 'vitest';
import { getTippedSongs, getTipScorers, getWinnerPickers, getWinnerPickStatus, joinNames, tipCallout } from './winnerPick';
import type { CountdownResult, FamilyMember, Song } from '../types';

const r = (songId: string, position: number): CountdownResult => ({ songId, position });
const song = (id: string): Song => ({ id, title: id, artist: 'x' });
const m = (name: string, winnerSongId?: string): FamilyMember => ({ id: name, name, votes: [], winnerSongId });

describe('getWinnerPickStatus', () => {
  it('is alive until the pick is played, then out', () => {
    expect(getWinnerPickStatus('a', [r('b', 5)], [])).toBe('alive');
    expect(getWinnerPickStatus('a', [r('a', 5)], [])).toBe('out');
  });

  it('is won when the pick is #1, and out for everyone else', () => {
    expect(getWinnerPickStatus('a', [r('a', 1)], [])).toBe('won');
    expect(getWinnerPickStatus('b', [r('a', 1)], [])).toBe('out');
  });

  it('is placed at #2 or #3, even once the #1 is in', () => {
    expect(getWinnerPickStatus('a', [r('a', 3)], [])).toBe('placed');
    expect(getWinnerPickStatus('a', [r('a', 2), r('b', 1)], [])).toBe('placed');
  });

  it('is none with no pick', () => {
    expect(getWinnerPickStatus(undefined, [r('a', 1)], [])).toBe('none');
  });
});

describe('getTippedSongs', () => {
  it('groups backers and puts live picks before knocked-out ones', () => {
    const tipped = getTippedSongs(
      [m('Sam', 'a'), m('Alex', 'b'), m('Jo', 'b'), m('Kim')],
      [song('a'), song('b')],
      [r('b', 4)],
      []
    );
    expect(tipped.map(t => [t.song.id, t.names, t.status, t.position])).toEqual([
      ['a', ['Sam'], 'alive', undefined],
      ['b', ['Alex', 'Jo'], 'out', 4],
    ]);
  });
});

describe('getWinnerPickers', () => {
  it('lists who called the #1', () => {
    expect(getWinnerPickers([m('Sam', 'a'), m('Alex', 'b'), m('Jo', 'a')], [r('a', 1)])).toEqual(['Sam', 'Jo']);
    expect(getWinnerPickers([m('Sam', 'a')], [r('a', 2)])).toEqual([]);
  });
});

describe('getTippedSongs order', () => {
  it('puts the #1 first, then #2 and #3, then live, then out', () => {
    const tipped = getTippedSongs(
      [m('A', 'a'), m('B', 'b'), m('C', 'c'), m('D', 'd'), m('E', 'e')],
      ['a', 'b', 'c', 'd', 'e'].map(song),
      [r('e', 9), r('c', 3), r('b', 2)],
      []
    );
    expect(tipped.map(t => [t.song.id, t.status])).toEqual([
      ['b', 'placed'], ['c', 'placed'], ['a', 'alive'], ['d', 'alive'], ['e', 'out'],
    ]);
  });
});

describe('getTipScorers', () => {
  it('lists who scored from their tip, best first', () => {
    expect(getTipScorers([m('Sam', 'c'), m('Jo', 'a'), m('Kim', 'z')], [r('a', 1), r('c', 3)])).toEqual([
      { name: 'Jo', position: 1, points: 50 },
      { name: 'Sam', position: 3, points: 10 },
    ]);
  });
});

describe('tipCallout', () => {
  const tipped = (results: CountdownResult[]) =>
    getTippedSongs([m('Sam', 'a'), m('Jo', 'a'), m('Kim', 'b')], [song('a'), song('b')], results, []);

  it('says whose tip landed at #3 or #2', () => {
    expect(tipCallout('a', 3, tipped([r('a', 3)]))).toBe("Consolation prize! Sam and Jo's tip lands at #3. +10 each");
    expect(tipCallout('b', 2, tipped([r('b', 2)]))).toBe("Consolation prize! Kim's tip lands at #2. +20");
  });

  it('calls the #1, or says nobody did', () => {
    expect(tipCallout('b', 1, tipped([r('b', 1)]))).toBe('Called it! Kim picks up +50');
    expect(tipCallout('c', 1, tipped([r('c', 1)]))).toBe('Nobody called the #1.');
    expect(tipCallout('c', 1, [])).toBeNull();
  });

  it('marks a tip going out lower down, and ignores untipped songs', () => {
    expect(tipCallout('a', 7, tipped([r('a', 7)]))).toBe("That was Sam and Jo's winner pick. Out at #7.");
    expect(tipCallout('c', 7, tipped([r('c', 7)]))).toBeNull();
  });
});

describe('joinNames', () => {
  it('reads naturally', () => {
    expect(joinNames(['Sam'])).toBe('Sam');
    expect(joinNames(['Sam', 'Jo'])).toBe('Sam and Jo');
    expect(joinNames(['Sam', 'Jo', 'Alex'])).toBe('Sam, Jo and Alex');
  });
});
