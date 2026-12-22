/**
 * Face-off: ranks a list from "which of these two do you like more?". Nobody is knocked out. Every song plays
 * once a round against one doing about as well as it, and the order comes from every result together.
 */
export interface Duel {
  id: string;
  /** With `draw`, the two are in no particular order */
  winner: string;
  loser: string;
  draw: boolean;
  round: number;
  /** Part of a "near the line" round */
  near: boolean;
  /** False once a result stops counting towards the order: a song was moved by hand, or a round was undone */
  counts: boolean;
}

/** Fewest songs worth comparing */
export const MIN_FACE_OFF = 4;
/** "Near the line" covers number 6 to number 15 */
export const NEAR = { from: 6, to: 15 };

/** How far apart the starting order puts the top and bottom song, and how firmly it holds them there */
const SPREAD = 3;
const HOLD = 0.35;

const pairKey = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);

/**
 * Each song's weight: where it starts, pushed up by wins and down by losses. A win over a song with more weight
 * pushes harder than one over a song with less. (A Bradley-Terry fit with the starting order as the prior.)
 */
export function weights(ids: string[], duels: Duel[]): Map<string, number> {
  const place = new Map(ids.map((id, i) => [id, i]));
  const start = ids.map((_, i) => (ids.length < 2 ? 0 : SPREAD * (0.5 - i / (ids.length - 1))));
  const games = duels
    .filter((d) => d.counts && place.has(d.winner) && place.has(d.loser))
    .map((d) => ({ a: place.get(d.winner)!, b: place.get(d.loser)!, score: d.draw ? 0.5 : 1 }));
  const w = [...start];
  // One song at a time (Newton steps), a few passes over the list; it settles quickly
  const mine: { other: number; score: number }[][] = ids.map(() => []);
  for (const { a, b, score } of games) {
    mine[a].push({ other: b, score });
    mine[b].push({ other: a, score: 1 - score });
  }
  for (let pass = 0; pass < 30; pass++) {
    for (let i = 0; i < w.length; i++) {
      let slope = -HOLD * (w[i] - start[i]);
      let curve = HOLD;
      for (const { other, score } of mine[i]) {
        const expected = 1 / (1 + Math.exp(w[other] - w[i]));
        slope += score - expected;
        curve += expected * (1 - expected);
      }
      w[i] += slope / curve;
    }
  }
  return new Map(ids.map((id, i) => [id, w[i]]));
}

/** The order the results point to. Songs level on weight keep the order they were in. */
export function rankByDuels(ids: string[], duels: Duel[]): string[] {
  const w = weights(ids, duels);
  return [...ids].sort((a, b) => w.get(b)! - w.get(a)!);
}

/** The songs a round covers: the whole list, or only the ones around the line */
export const faceOffPool = (ids: string[], near: boolean) => (near ? ids.slice(NEAR.from - 1, NEAR.to) : ids);

/** The list's new order after a round. A near the line round only swaps the songs it covers. */
export function applyDuels(ids: string[], duels: Duel[], near: boolean): string[] {
  if (!near) return rankByDuels(ids, duels);
  return [...ids.slice(0, NEAR.from - 1), ...rankByDuels(faceOffPool(ids, true), duels), ...ids.slice(NEAR.to)];
}

export interface RoundState {
  round: number;
  /** Pairs already decided this round, and how many it has */
  done: number;
  total: number;
  /** Null once the round is finished */
  pair: [string, string] | null;
}

/**
 * Who the first song meets, when everyone in `left` is paired with the closest song they haven't met. Looks ahead
 * so the last few aren't left with only old opponents. Null if there's no such way to pair them all.
 */
function freshOpponent(left: string[], hasMet: (a: string, b: string) => boolean): string | null {
  let tries = 0;
  const pairUp = (rest: string[]): string | null => {
    const [first, ...others] = rest;
    for (const id of others) {
      if (hasMet(first, id)) continue;
      if (++tries > 2000) return null;
      const next = others.filter((x) => x !== id);
      if (next.length === 0 || pairUp(next)) return id;
    }
    return null;
  };
  return pairUp(left);
}

/**
 * Where a round is up to, and who meets next: the best song still to play, against the closest one it hasn't met
 * (or has met least, once they've all met). Pass `resume` when Face-off opens, so a round with only a song or two left over (someone sat out, or a
 * song was added since) starts the next one instead.
 */
export function roundState(ids: string[], duels: Duel[], near: boolean, resume = false): RoundState {
  const pool = faceOffPool(ids, near);
  const mine = duels.filter((d) => d.near === near);
  let round = mine.reduce((max, d) => Math.max(max, d.round), 1);
  let current = mine.filter((d) => d.round === round);
  const played = new Set(current.flatMap((d) => [d.winner, d.loser]));
  let left = pool.filter((id) => !played.has(id));
  if (resume && current.length > 0 && left.length < 4) {
    round += 1;
    current = [];
    left = pool;
  }
  const done = current.length;
  const total = done + Math.floor(left.length / 2);
  if (left.length < 2) return { round, done, total, pair: null };

  const met = new Map<string, number>();
  const games = new Map<string, number>();
  for (const d of duels) {
    met.set(pairKey(d.winner, d.loser), (met.get(pairKey(d.winner, d.loser)) ?? 0) + 1);
    for (const id of [d.winner, d.loser]) games.set(id, (games.get(id) ?? 0) + 1);
  }
  const times = (a: string, b: string) => met.get(pairKey(a, b)) ?? 0;
  // With an odd number, whoever has played most sits this one out (the lowest of them)
  if (left.length % 2) {
    const sitting = left.reduce((most, id) => ((games.get(id) ?? 0) >= (games.get(most) ?? 0) ? id : most));
    left = left.filter((id) => id !== sitting);
  }
  const [first, ...others] = left;
  const second = freshOpponent(left, (a, b) => times(a, b) > 0)
    ?? others.reduce((best, id) => (times(first, id) < times(first, best) ? id : best));
  // Swap sides now and then, so the higher song isn't always on the same one
  return { round, done, total, pair: (round + done) % 2 ? [first, second] : [second, first] };
}
