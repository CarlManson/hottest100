import { describe, expect, it } from 'vitest';
import { applyDuels, rankByDuels, roundState, weights, type Duel } from './faceOff';

const songs = (n: number) => Array.from({ length: n }, (_, i) => `s${i + 1}`);
let next = 0;
const duel = (winner: string, loser: string, more: Partial<Duel> = {}): Duel =>
  ({ id: `d${next++}`, winner, loser, draw: false, round: 1, near: false, counts: true, ...more });

describe('face-off order', () => {
  it('keeps the order until there are results, and never loses a song', () => {
    expect(rankByDuels(songs(6), [])).toEqual(songs(6));
    expect([...rankByDuels(songs(6), [duel('s6', 's1')])].sort()).toEqual(songs(6));
  });

  it('moves winners up and losers down, and more for beating a higher song', () => {
    const before = weights(songs(10), []);
    const beatTop = weights(songs(10), [duel('s9', 's1')]);
    const beatLow = weights(songs(10), [duel('s9', 's10')]);
    expect(beatTop.get('s9')!).toBeGreaterThan(beatLow.get('s9')!);
    expect(beatLow.get('s9')!).toBeGreaterThan(before.get('s9')!);
    expect(beatTop.get('s1')!).toBeLessThan(before.get('s1')!);
  });

  it('ignores results that no longer count, and songs that have left', () => {
    expect(rankByDuels(songs(4), [duel('s4', 's1', { counts: false }), duel('s4', 'gone')])).toEqual(songs(4));
  });

  it('pulls two songs together on a draw', () => {
    const before = weights(songs(10), []);
    const after = weights(songs(10), [duel('s1', 's10', { draw: true })]);
    expect(after.get('s1')! - after.get('s10')!).toBeLessThan(before.get('s1')! - before.get('s10')!);
  });

  it('only swaps numbers 6 to 15 in a near the line round', () => {
    const after = applyDuels(songs(20), [duel('s15', 's6', { near: true }), duel('s15', 's7', { near: true })], true);
    expect(after.slice(0, 5)).toEqual(songs(5));
    expect(after.slice(15)).toEqual(songs(20).slice(15));
    expect(after.slice(5, 15)).not.toEqual(songs(20).slice(5, 15));
  });
});

/** Plays whole rounds, always preferring the lower number */
function play(ids: string[], duels: Duel[], near = false) {
  const met: string[] = [];
  for (;;) {
    const s = roundState(ids, duels, near);
    if (!s.pair) return met;
    const [a, b] = [...s.pair].sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)));
    met.push(`${a} ${b}`);
    duels.push(duel(a, b, { round: s.round, near }));
  }
}

describe('face-off rounds', () => {
  it('plays everyone once, with one sitting out of an odd list', () => {
    const duels: Duel[] = [];
    expect(roundState(songs(8), duels, false)).toMatchObject({ round: 1, done: 0, total: 4 });
    expect(new Set(play(songs(8), duels).flatMap((p) => p.split(' '))).size).toBe(8);
    expect(play(songs(7), []).length).toBe(3);
  });

  it('gives every song a new opponent each round while it can', () => {
    const duels: Duel[] = [];
    const seen = play(songs(12), duels);
    for (let r = 2; r <= 8; r++) {
      const s = roundState(songs(12), duels, false, true);
      expect(s).toMatchObject({ round: r, done: 0, total: 6 });
      const [a, b] = s.pair!;
      duels.push(duel(a, b, { round: r }));
      seen.push([a, b].sort((x, y) => Number(x.slice(1)) - Number(y.slice(1))).join(' '), ...play(songs(12), duels));
    }
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('takes turns sitting out of an odd list', () => {
    const duels: Duel[] = [];
    const out = [1, 2, 3].map(() => {
      const s = roundState(songs(5), duels, false, true);
      const [a, b] = s.pair!;
      duels.push(duel(a, b, { round: s.round }));
      const played = new Set([a, b, ...play(songs(5), duels).flatMap((p) => p.split(' '))]);
      return songs(5).find((id) => !played.has(id));
    });
    expect(new Set(out).size).toBe(3);
  });

  it('carries on a half-finished round, with songs added since', () => {
    const duels = [duel('s1', 's2')];
    expect(roundState([...songs(6), 's7', 's8'], duels, false, true)).toMatchObject({ round: 1, done: 1, total: 4 });
  });

  it('finds the real order over enough rounds', () => {
    let ids = songs(20).sort((a, b) => a.localeCompare(b)).reverse();
    const duels: Duel[] = [];
    for (let r = 1; r <= 8; r++) {
      const s = roundState(ids, duels, false, true);
      const [a, b] = [...s.pair!].sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)));
      duels.push(duel(a, b, { round: s.round }));
      play(ids, duels);
      ids = applyDuels(ids, duels, false);
    }
    expect(ids.slice(0, 10).filter((id) => Number(id.slice(1)) <= 10).length).toBeGreaterThanOrEqual(9);
  });
});
