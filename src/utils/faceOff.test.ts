import { describe, expect, it } from 'vitest';
import { CHEERS, countingDuels, faceOffLevel, losingRun, nextPair, pickOutcome, picksNeeded, rankByDuels, weights, type Duel } from './faceOff';

const songs = (n: number) => Array.from({ length: n }, (_, i) => `s${i + 1}`);
let next = 0;
const duel = (winner: string, loser: string, more: Partial<Duel> = {}): Duel =>
  ({ id: `d${next++}`, winner, loser, draw: false, counts: true, ...more });

describe('face-off order', () => {
  it('keeps the order until there are results, and never loses a song', () => {
    expect(rankByDuels(songs(6), [])).toEqual(songs(6));
    expect([...rankByDuels(songs(6), [duel('s6', 's1')])].sort()).toEqual(songs(6));
  });

  it('moves winners up and losers down, and more for beating a higher song', () => {
    const before = weights(songs(10), []);
    // s1 has beaten a few, s10 has lost a few
    const form = [duel('s1', 's2'), duel('s1', 's3'), duel('s4', 's10'), duel('s5', 's10')];
    const beatTop = weights(songs(10), [...form, duel('s9', 's1')]);
    const beatLow = weights(songs(10), [...form, duel('s9', 's10')]);
    expect(beatTop.get('s9')!).toBeGreaterThan(beatLow.get('s9')!);
    expect(beatLow.get('s9')!).toBeGreaterThan(before.get('s9')!);
    expect(beatTop.get('s1')!).toBeLessThan(weights(songs(10), form).get('s1')!);
  });

  it('ignores results that no longer count, or that are only between songs that have left', () => {
    expect(rankByDuels(songs(4), [duel('s4', 's1', { counts: false }), duel('gone', 'gone too')])).toEqual(songs(4));
  });

  it('keeps what the others did against a song that has left', () => {
    expect(rankByDuels(songs(3), [duel('gone', 's1'), duel('s3', 'gone')])).toEqual(['s3', 's2', 's1']);
  });

  it('pulls two songs together on a draw', () => {
    const win = [duel('s1', 's10')];
    const before = weights(songs(10), win);
    const after = weights(songs(10), [...win, duel('s1', 's10', { draw: true })]);
    expect(after.get('s1')! - after.get('s10')!).toBeLessThan(before.get('s1')! - before.get('s10')!);
  });
});

describe('a losing run', () => {
  const lost = (n: number) => Array.from({ length: n }, (_, i) => duel(`s${i + 1}`, 's12'));
  it('asks at every third loss in a row', () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => losingRun(songs(12), lost(n)))).toEqual([null, null, 3, null, null, 6]);
  });
  it('starts again after a win or a draw', () => {
    expect(losingRun(songs(12), [...lost(2), duel('s12', 's5'), duel('s6', 's12')])).toBeNull();
    expect(losingRun(songs(12), [...lost(2), duel('s12', 's5', { draw: true }), duel('s6', 's12')])).toBeNull();
  });
  it('never asks with ten songs or fewer, about a locked song, or about one in the ten', () => {
    expect(losingRun([...songs(9), 's12'], lost(3))).toBeNull();
    expect(losingRun(songs(12), lost(3), new Set(['s12']))).toBeNull();
    // Nothing else has lost more, but two wins first keep it in the ten
    const form = ['s7', 's8', 's9', 's10', 's11'].flatMap((id) => [duel('s12', id), duel('s1', id)]);
    expect(losingRun(songs(12), [...form, ...lost(3)])).toBeNull();
  });
  it('leaves fewer picks to go once the song is out', () => {
    const played = lost(3);
    const togo = (ids: string[]) => picksNeeded(ids) - countingDuels(ids, played).length;
    expect(togo(songs(11))).toBe(togo(songs(12)) - 2);
  });
});

describe('the starting order', () => {
  it('has no say in the weights', () => {
    const duels = [duel('s1', 's2'), duel('s3', 's4'), duel('s1', 's3'), duel('s5', 's2')];
    const down = weights(songs(6), duels);
    const up = weights([...songs(6)].reverse(), duels);
    for (const id of songs(6)) expect(up.get(id)!).toBeCloseTo(down.get(id)!, 3);
  });

  it('finds the same top ten whether the best songs start first or last', () => {
    for (const ids of [songs(30), [...songs(30)].reverse()]) {
      const top = rankByDuels(ids, play(ids, [], picksNeeded(ids))).slice(0, 10);
      expect(top.filter((id) => Number(id.slice(1)) <= 10).length).toBeGreaterThanOrEqual(8);
    }
  });

  it('only holds songs that have not played yet', () => {
    expect(rankByDuels(songs(5), [duel('s5', 's1')])).toEqual(['s5', 's2', 's3', 's4', 's1']);
  });
});

describe('fair turns', () => {
  it('leaves no song far behind, while songs near number ten still play most', () => {
    const ids = songs(42);
    const duels = play(ids, [], 42 * 5);
    const games = ids.map((id) => duels.filter((d) => d.winner === id || d.loser === id).length);
    expect(Math.min(...games)).toBeGreaterThanOrEqual(4);
    const near = games.slice(6, 14).reduce((a, b) => a + b) / 8;
    expect(near).toBeGreaterThan(games.slice(30).reduce((a, b) => a + b) / 12);
  });

  it('brings back songs that were already left behind', () => {
    const ids = songs(12);
    // s1 to s10 have met each other over and over; s11 and s12 only had their first two games
    const duels = [duel('s1', 's11'), duel('s2', 's11'), duel('s3', 's12'), duel('s4', 's12')];
    for (let i = 0; i < 60; i++) duels.push(duel(`s${(i % 9) + 1}`, `s${(i % 9) + 2}`));
    expect(nextPair(ids, duels)!.some((id) => id === 's11' || id === 's12')).toBe(true);
  });
});

describe('locked songs in face-off', () => {
  it('never play, and keep their number', () => {
    const ids = songs(16);
    const locked = new Set(['s3', 's12']);
    const duels: Duel[] = [];
    for (let i = 0; i < 60; i++) {
      const pair = nextPair(ids, duels, locked)!;
      expect(pair.some((id) => locked.has(id))).toBe(false);
      duels.push(duel(...([...pair].sort(byNumber).reverse() as [string, string])));
    }
    const order = rankByDuels(ids, duels, locked);
    expect([order[2], order[11]]).toEqual(['s3', 's12']);
    expect(order[0]).toBe('s16');
    expect(nextPair(songs(3), [], new Set(['s1', 's2']))).toBeNull();
  });
});

const byNumber = (a: string, b: string) => Number(a.slice(1)) - Number(b.slice(1));
/** Makes `picks` picks, always preferring the lower number */
function play(ids: string[], duels: Duel[], picks: number) {
  for (let i = 0; i < picks; i++) duels.push(duel(...([...nextPair(ids, duels)!].sort(byNumber) as [string, string])));
  return duels;
}
const gamesOf = (id: string, duels: Duel[]) => duels.filter((d) => d.winner === id || d.loser === id).length;

describe('face-off pairs', () => {
  it('gives every song a couple of games first', () => {
    const duels = play(songs(20), [], 24);
    expect(Math.min(...songs(20).map((id) => gamesOf(id, duels)))).toBeGreaterThanOrEqual(2);
  });

  it('keeps going well past the minimum, and never pairs a song with itself', () => {
    const duels = play(songs(5), [], 100);
    expect(duels.every((d) => d.winner !== d.loser)).toBe(true);
    expect(nextPair(songs(5), duels)).not.toBeNull();
    expect(nextPair(['s1'], [])).toBeNull();
  });

  it('rarely repeats a pair before the minimum', () => {
    const ids = songs(30);
    const duels = play(ids, [], picksNeeded(ids));
    const pairs = duels.map((d) => [d.winner, d.loser].sort().join(' '));
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it('then spends more picks near the line than at the bottom', () => {
    const duels = play(songs(40), [], 160);
    const games = (from: number, to: number) => songs(40).slice(from, to).reduce((n, id) => n + gamesOf(id, duels), 0) / (to - from);
    expect(games(5, 15)).toBeGreaterThan(games(30, 40));
  });

  it('puts a song added later at the front of the queue', () => {
    const duels = play(songs(12), [], 30);
    expect(nextPair([...songs(12), 's13'], duels)).toContain('s13');
  });

  it('gives a moved song fresh games, because its old results stopped counting', () => {
    const duels = play(songs(12), [], 30).map((d) => (d.winner === 's5' || d.loser === 's5' ? { ...d, counts: false } : d));
    expect(nextPair(songs(12), duels)).toContain('s5');
    expect(countingDuels(songs(12), duels).some((d) => d.winner === 's5' || d.loser === 's5')).toBe(false);
  });

  it('finds the real top ten by the minimum', () => {
    // A jumbled start: s1, s8, s15, …
    const ids = Array.from({ length: 30 }, (_, i) => `s${((i * 7) % 30) + 1}`);
    const top = rankByDuels(ids, play(ids, [], picksNeeded(ids))).slice(0, 10);
    expect(top.filter((id) => Number(id.slice(1)) <= 10).length).toBeGreaterThanOrEqual(8);
  });
});

describe('face-off moments', () => {
  it('goes up a level at each quarter, then stays on the encore', () => {
    expect([0, 9, 10, 20, 30, 39, 40, 400].map((done) => faceOffLevel(done, 40).name)).toEqual(
      ['Sound check', 'Sound check', 'Support act', 'Main stage', 'Headliner', 'Headliner', 'Encore', 'Encore']);
  });

  it('says how far each song moved, and calls out the big ones', () => {
    // Three wins against three losses, then the lower one wins
    const form = ['s5', 's6', 's7'].flatMap((id) => [duel('s2', id), duel(id, 's9')]);
    const upset = pickOutcome(songs(20), [...form, duel('s9', 's2')]);
    expect(upset.callout).toBe('Upset!');
    const first = pickOutcome(songs(20), [duel('s9', 's2')]);
    expect(first.winner[1]).toBeLessThan(first.winner[0]);
    expect(first.loser[1]).toBeGreaterThan(first.loser[0]);
    // Nobody knows which is better yet, however far apart they started
    expect(pickOutcome(songs(20), [duel('s19', 's2')]).callout).not.toBe('Upset!');
    expect(pickOutcome(songs(20), [duel('s2', 's5'), duel('s2', 's6'), duel('s19', 's2')]).callout).not.toBe('Upset!');
    // Past the first level, places mean something
    const warm = play(songs(20), [], 12);
    const order = rankByDuels(songs(20), warm);
    expect(pickOutcome(songs(20), [...warm, duel(order[1], order[0])]).callout).toBe('New number 1!');
    expect(pickOutcome(songs(20), [...warm, duel(order[10], order[9])]).callout).toBe('Into your ten!');
    expect(pickOutcome(songs(20), [duel('s3', 's4', { draw: true })]).callout).toBe('Dead heat!');
    expect(pickOutcome(songs(20), [duel('s4', 's5'), duel('s4', 's6'), duel('s4', 's7')]).callout).toBe('3 in a row!');
  });

  it('cheers some of the other wins, more of them early on, and rarely the same way twice running', () => {
    const all = play(songs(40), [], 160);
    const said = all.map((_, i) => pickOutcome(songs(40), all.slice(0, i + 1)).callout).map((c) => (c && CHEERS.includes(c) ? c : null));
    const early = said.slice(0, 40).filter(Boolean).length;
    expect(early).toBeGreaterThan(8);
    expect(early).toBeLessThan(32);
    const later = said.slice(40).filter(Boolean).length;
    expect(later).toBeGreaterThan(3);
    expect(later).toBeLessThan(40);
    const cheers = said.filter(Boolean);
    expect(cheers.filter((c, i) => i > 0 && c === cheers[i - 1]).length).toBeLessThan(3);
  });
});
