import { describe, expect, it } from 'vitest';
import { matchPastedSongs } from './pasteSongs';
import { listAsText } from './explorerList';
import type { Song } from '../types';

const song = (id: string, artist: string, title: string, clip?: string): Song => ({
  id, artist, title, previewUrl: clip && `https://example.com/samples/${clip}.m4a`,
});

const songs = [
  song('man', 'Olivia Dean', 'Man I Need', '1234abcd-0000'),
  song('luck', 'Chappell Roan', 'Good Luck, Babe!'),
  song('love1', 'Ruel', 'Love Me'),
  song('love2', 'Ruby Fields', 'Love Me'),
  song('creep', 'Vera Blue', 'Creep [triple j Like A Version 2026]'),
  song('99', 'Someone', '99 Problems'),
  song('by', 'Clairo', 'Stand by Me'),
];
const ids = (text: string, tracks = {}) => matchPastedSongs(text, songs, tracks).matches.map((m) => m.song.id);

describe('paste a list', () => {
  it('reads artist and title either way round, numbered or not', () => {
    expect(ids('1. Olivia Dean - Man I Need\nGood Luck Babe – Chappell Roan\n3) Creep by Vera Blue\nRuel, Love Me')).toEqual(['man', 'luck', 'creep', 'love1']);
    expect(ids('99 Problems - Someone\nStand by Me by Clairo')).toEqual(['99', 'by']);
  });

  it('reads a title and artist on separate lines, skipping other text', () => {
    const result = matchPastedSongs('Your Votes\nLove Me\nRuby Fields\n\nMan I Need\nOlivia Dean\nRemove', songs);
    expect(result.matches.map((m) => m.song.id)).toEqual(['love2', 'man']);
    expect(result.matches.every((m) => !m.unsure)).toBe(true);
    expect(result.notFound).toEqual(['Your Votes', 'Remove']);
  });

  it('offers every song with a title when that is all there is, as a guess', () => {
    const result = matchPastedSongs('love me', songs);
    expect(result.matches.map((m) => [m.song.id, m.unsure])).toEqual([['love1', true], ['love2', true]]);
  });

  it('reads Spotify links through the clip file name', () => {
    const track = 'A'.repeat(22);
    const other = 'B'.repeat(22);
    const result = matchPastedSongs(
      `https://open.spotify.com/intl-au/track/${track}?si=1 spotify:track:${other}`, songs, { '1234ABCD': track });
    expect(result.matches.map((m) => m.song.id)).toEqual(['man']);
    expect(result.notFound).toEqual([`spotify:track:${other}`]);
  });

  it('lists each song once and forgives small typos', () => {
    expect(ids('Olivia Dean - Man I Need\nOlivia Dean - Man I Ned')).toEqual(['man']);
    expect(matchPastedSongs('Nobody - Nothing Like It', songs)).toEqual({ matches: [], notFound: ['Nobody - Nothing Like It'] });
  });

  it('reads back a list copied from Explorer', () => {
    expect(matchPastedSongs(listAsText(songs), songs).matches.map((m) => m.song.id)).toEqual(songs.map((s) => s.id));
  });
});
