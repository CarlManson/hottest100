import { describe, expect, it } from 'vitest';
import type { Song } from '../types';
import { losingRun, nextPair, pickOutcome, rankByDuels, type Duel } from './faceOff';
import { artistsOf, type FaceOffRules, NO_RULES, ruleBook } from './faceOffRules';

const none = new Set<string>();
/** Songs s1, s2… each by its own artist, not Aussie, unless `more` says otherwise */
const make = (n: number, more: Record<string, Partial<Song>> = {}) => {
  const ids = Array.from({ length: n }, (_, i) => `s${i + 1}`);
  return { ids, songs: new Map(ids.map((id) => [id, { id, title: id, artist: `Artist ${id}`, ...more[id] } as Song])) };
};
const arrange = (rules: Partial<FaceOffRules>, { ids, songs }: ReturnType<typeof make>, locked: ReadonlySet<string> = none) =>
  ruleBook({ ...NO_RULES, ...rules }, songs)!.arrange(ids, locked);
const aussie = { isAustralian: true };

describe('face-off rules', () => {
  it('is nothing at all with no rules on', () => expect(ruleBook(NO_RULES, new Map())).toBeUndefined());

  it('finds every artist on a song without cutting up one name', () => {
    expect(artistsOf('Drake, Future & Molly Santana')).toEqual(['drake', 'future', 'molly santana']);
    expect(artistsOf('Florence + The Machine')).toEqual(['florence + the machine']);
  });

  it('keeps an artist to their best song, collabs included', () => {
    const list = make(13, { s1: { artist: 'Drake' }, s3: { artist: 'Drake, Future & Molly Santana' }, s5: { artist: 'drake' } });
    expect(arrange({ perArtist: 1 }, list)).toEqual(['s1', 's2', 's4', 's6', 's7', 's8', 's9', 's10', 's11', 's12', 's3', 's5', 's13']);
    expect(arrange({ perArtist: 2 }, list).slice(0, 10)).toEqual(['s1', 's2', 's3', 's4', 's6', 's7', 's8', 's9', 's10', 's11']);
    const book = ruleBook({ ...NO_RULES, perArtist: 1 }, list.songs)!;
    expect([...book.keptOut(list.ids, none)]).toEqual([['s3', 'artist'], ['s5', 'artist']]);
    expect(book.met(list.ids, none)).toBe(true);
  });

  it('makes room for Aussie songs, or puts them all first', () => {
    const list = make(16, { s2: aussie, s11: aussie, s12: aussie, s13: aussie, s14: aussie, s15: aussie });
    expect(arrange({ aussie: 'half' }, list).slice(0, 10)).toEqual(['s1', 's2', 's3', 's4', 's5', 's6', 's11', 's12', 's13', 's14']);
    expect(arrange({ aussie: 'first' }, list).slice(0, 8)).toEqual(['s2', 's11', 's12', 's13', 's14', 's15', 's1', 's3']);
  });

  it('counts locked songs and never moves them', () => {
    const list = make(12, { s1: { artist: 'Drake' }, s4: { artist: 'Drake' }, s12: { title: 'Jump [triple j Like A Version 2026]' } });
    const after = arrange({ perArtist: 1 }, list, new Set(['s4']));
    expect(after.indexOf('s4')).toBe(3);
    expect(after.indexOf('s1')).toBeGreaterThan(9);
    expect([...after].sort()).toEqual([...list.ids].sort());
  });

  it('fills the ten anyway when the list is too short for the rules, and says so', () => {
    const cover = { title: 'Jump [triple j Like A Version 2026]' };
    const list = make(11, { s1: cover, s2: cover });
    expect(arrange({ noCovers: true }, list)).toEqual(['s3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's1', 's2']);
    expect(ruleBook({ ...NO_RULES, noCovers: true }, list.songs)!.met(list.ids, none)).toBe(false);
    expect(ruleBook({ ...NO_RULES, aussie: 'half' }, list.songs)!.met(list.ids, none)).toBe(false);
  });

  it('treats an artist\'s songs the same until the ten is chosen', () => {
    const list = make(14, { s1: { artist: 'Drake' }, s4: { artist: 'Drake' } });
    const book = ruleBook({ ...NO_RULES, perArtist: 1 }, list.songs)!;
    const at = new Map(list.ids.map((id, i) => [id, 7 - i]));
    const far = (ranking: string[]) => book.distance(ranking, ranking, none, (id) => at.get(id)!);
    // The race for the artist's spot is as close for one as for the other
    expect(far(list.ids)('s4')).toBe(far(list.ids)('s1'));

    // Second best by its artist but well inside the ten on results: shown where its results put it, and never offered up
    let n = 0;
    const duel = (winner: string, loser: string): Duel => ({ id: `r${n++}`, winner, loser, draw: false, counts: true });
    const form = list.ids.slice(4).flatMap((id) => [duel('s1', id), duel('s4', id)]);
    const losses = ['s1', 's1', 's1'].map((id) => duel(id, 's4'));
    const duels = [...form, ...losses];
    expect(rankByDuels(list.ids, duels, none, book).indexOf('s4')).toBeGreaterThan(9);
    expect(pickOutcome(list.ids, duels, none, book).loser[1]).toBeLessThanOrEqual(10);
    expect(losingRun(list.ids, duels, none, book)).toBeNull();
    // And it takes the spot once it's ahead
    const passed = [...form, duel('s4', 's1'), duel('s4', 's1')];
    const after = rankByDuels(list.ids, passed, none, book);
    expect(after.indexOf('s4')).toBeLessThan(10);
    expect(after.indexOf('s1')).toBeGreaterThan(9);
  });

  it('spends the close calls on songs that can still make the ten', () => {
    const list = make(24, Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`s${i * 2 + 1}`, aussie])));
    const book = ruleBook({ ...NO_RULES, aussie: 'first' }, list.songs)!;
    const count = (rules?: typeof book) => {
      const duels: Duel[] = [];
      for (let i = 0; i < 72; i++) {
        const [a, b] = nextPair(list.ids, duels, none, rules)!;
        const [winner, loser] = Number(a.slice(1)) < Number(b.slice(1)) ? [a, b] : [b, a];
        duels.push({ id: `${i}`, winner, loser, draw: false, counts: true });
      }
      if (rules) expect(rankByDuels(list.ids, duels, none, rules).slice(0, 10).every((id) => list.songs.get(id)!.isAustralian)).toBe(true);
      return duels.flatMap((d) => [d.winner, d.loser]).filter((id) => list.songs.get(id)!.isAustralian).length;
    };
    expect(count(book)).toBeGreaterThan(count());
  });
});
