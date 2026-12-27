import { describe, expect, it } from 'vitest';
import type { FamilyMember, Song } from '../types';
import { finalHeatPosition, mostAlike, mateStories, mostUnusual, preShowPreviewMinutes, preShowSlides, slideAt, unfinishedMates } from './preShow';

const songs: Song[] = Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, title: `Song ${i}`, artist: `Band ${i}`, isAustralian: i % 2 === 0 }));
const mate = (id: string, from: number, count = 10, winnerSongId?: string): FamilyMember => ({
  id, name: id, winnerSongId,
  votes: Array.from({ length: count }, (_, i) => ({ songId: `s${from + i}`, rank: i + 1 })),
});

describe('pre-show slides', () => {
  it('finds the pairs with the most songs in common', () => {
    const pairs = mostAlike([mate('a', 0), mate('b', 4), mate('c', 9)]);
    expect(pairs.map((p) => p.mates.map((m) => m.id))).toEqual([['a', 'b']]);
    expect(pairs[0].songIds).toHaveLength(6);
    expect(mostAlike([mate('a', 0), mate('b', 9)])).toEqual([]); // one song isn't much
  });

  it('names the most unusual list only when it says something', () => {
    expect(mostUnusual([mate('a', 0), mate('b', 4), mate('c', 30)])?.mate.id).toBe('c');
    expect(mostUnusual([mate('a', 0), mate('b', 20)])).toBeNull();
    expect(mostUnusual([mate('a', 0), mate('b', 20), mate('c', 40)])).toBeNull(); // everyone ties
  });

  it('lists unfinished mates, furthest behind first', () => {
    const list = unfinishedMates([mate('done', 0, 10, 's1'), mate('tipless', 0), mate('short', 0, 3)], true);
    expect(list.map((u) => [u.mate.id, u.picks, u.needsTip])).toEqual([['short', 3, true], ['tipless', 10, true]]);
    expect(unfinishedMates([mate('tipless', 0)], false)).toEqual([]);
  });

  it('gives a card only to mates with something remarkable to say', () => {
    const story = (members: FamilyMember[], list = songs) => mateStories(members, list).map((s) => [s.mate.id, s.story.kind]);
    // Different picks, but nothing special about any of them
    expect(story([mate('a', 0), mate('b', 10), mate('c', 20)])).toEqual([]);
    // Three songs by one artist
    const fanOf = songs.map((s, i) => (i < 3 ? { ...s, artist: 'Band X' } : s));
    expect(story([mate('a', 0), mate('b', 10)], fanOf)).toEqual([['a', 'fan']]);
    // A tip that isn't in their own list, but not when the list isn't finished
    expect(story([mate('a', 0, 10, 's30'), mate('b', 10, 10, 's11')])).toEqual([['a', 'tip-left-out']]);
    expect(story([mate('a', 0, 9, 's30')])).toEqual([]);
    const homegrown = songs.map((s, i) => ({ ...s, isAustralian: i < 10 || i % 2 === 0 }));
    expect(story([mate('a', 0), mate('b', 10)], homegrown)).toEqual([['a', 'all-aussie']]);
    const imports = songs.map((s, i) => ({ ...s, isAustralian: i === 0 || (i >= 10 && i % 2 === 0) }));
    expect(story([mate('a', 0), mate('b', 10)], imports)).toEqual([['a', 'few-aussie']]);
  });

  it('skips a story that half the party shares', () => {
    const homegrown = songs.map((s) => ({ ...s, isAustralian: true }));
    expect(mateStories([mate('a', 0), mate('b', 10), mate('c', 20)], homegrown)).toEqual([]);
  });

  it('shows every slide in turn, with or without the last call', () => {
    const members = [mate('a', 0, 10, 's1'), mate('b', 4, 10, 's5'), mate('c', 5, 10, 's6'), mate('d', 12, 10, 's50')];
    const slides = preShowSlides(members, songs);
    expect(new Set(slides.map((s) => s.kind))).toEqual(new Set(['favourites', 'tips', 'alike', 'unusual', 'mate']));
    const seen = (unfinished: ReturnType<typeof unfinishedMates>) =>
      new Set(Array.from({ length: 60 }, (_, n) => slideAt(n, slides, unfinished)?.key));
    expect(seen([]).size).toBe(slides.length);
    expect(seen([]).has('last-call')).toBe(false);
    const short = unfinishedMates([mate('e', 0, 2)], true);
    expect(seen(short).size).toBe(slides.length + 1);
    expect(slideAt(4, slides, short)?.kind).toBe('last-call');
  });

  it('shows nothing rather than filler', () => {
    expect(preShowSlides([], songs)).toEqual([]);
    expect(preShowSlides([mate('a', 0), mate('b', 10)], songs)).toEqual([]);
    expect(slideAt(5, [], [])).toBeNull();
    expect(slideAt(5, [], unfinishedMates([mate('a', 0, 3)], true))?.kind).toBe('last-call');
  });
});

describe('pre-show timing', () => {
  it('heats up over the last ten minutes', () => {
    expect(finalHeatPosition(601)).toBeNull();
    expect(finalHeatPosition(600)).toBe(100);
    expect(finalHeatPosition(300)).toBe(50);
    expect(finalHeatPosition(1)).toBe(2);
    expect(finalHeatPosition(0)).toBeNull();
  });

  it('reads the preview link', () => {
    expect(preShowPreviewMinutes('?group=x')).toBeNull();
    expect(preShowPreviewMinutes('?preshow=2')).toBe(2);
    expect(preShowPreviewMinutes('?preshow')).toBe(30);
    expect(preShowPreviewMinutes('?preshow=nope')).toBe(30);
    expect(preShowPreviewMinutes('?preshow=99999')).toBe(720);
  });
});
