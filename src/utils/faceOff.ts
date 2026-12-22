import { TEN } from './explorerList';

/**
 * Face-off: ranks a list from "which of these two do you like more?". Nobody is knocked out. It runs for as long
 * as someone keeps picking, and the order comes from every result together.
 */
export interface Duel {
  id: string;
  /** With `draw`, the two are in no particular order */
  winner: string;
  loser: string;
  draw: boolean;
  /** False once a result stops counting towards the order: a song was moved by hand */
  counts: boolean;
}

/** Fewest songs worth comparing */
export const MIN_FACE_OFF = 4;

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

/**
 * Picks it takes before the order is worth trusting: two for every song in the list, so each plays about four
 * times. In simulations from a random order that found about 8 of someone's real top ten in a list of 25, and
 * 7 or 8 in a list of 40. More picks keep improving it.
 */
export const picksNeeded = (ids: string[]) => ids.length * 2;

/** The results the order is worked out from: still counting, and between two songs in the list */
export function countingDuels(ids: string[], duels: Duel[]): Duel[] {
  const inList = new Set(ids);
  return duels.filter((d) => d.counts && inList.has(d.winner) && inList.has(d.loser));
}

/** Every song plays this often before the close calls take over */
const PLAY_ALL = 2;

/**
 * Who meets next, for as long as they want to keep going. First every song gets a couple of games (songs added
 * later go to the front of the queue). After that it favours songs close to the line under number 10 and ones
 * that have played least, since that's where another answer tells us most. The opponent is whoever has the
 * closest weight, leaning away from pairs that have met before.
 */
export function nextPair(ids: string[], duels: Duel[]): [string, string] | null {
  if (ids.length < 2) return null;
  const w = weights(ids, duels);
  const order = rankByDuels(ids, duels);
  const weight = (id: string) => w.get(id)!;

  const games = new Map<string, number>();
  for (const d of countingDuels(ids, duels)) {
    for (const id of [d.winner, d.loser]) games.set(id, (games.get(id) ?? 0) + 1);
  }
  const played = (id: string) => games.get(id) ?? 0;
  const met = new Map<string, number>();
  for (const d of duels) met.set(pairKey(d.winner, d.loser), (met.get(pairKey(d.winner, d.loser)) ?? 0) + 1);
  // Not the same song several times in a row
  const recent = new Set(duels.slice(-Math.min(3, Math.floor(ids.length / 4))).flatMap((d) => [d.winner, d.loser]));

  const fewest = Math.min(...order.map(played));
  let first: string;
  if (fewest < PLAY_ALL) {
    first = order.find((id) => played(id) === fewest)!;
  } else {
    const line = order.length > TEN ? (weight(order[TEN - 1]) + weight(order[TEN])) / 2 : null;
    const interest = (id: string) => -(line === null ? 0 : Math.abs(weight(id) - line)) - Math.log(1 + played(id));
    const rested = order.filter((id) => !recent.has(id));
    first = (rested.length > 0 ? rested : order).reduce((best, id) => (interest(id) > interest(best) ? id : best));
  }
  const cost = (id: string) =>
    Math.abs(weight(id) - weight(first))
    + 3 * (met.get(pairKey(first, id)) ?? 0)
    + (fewest < PLAY_ALL && played(id) > fewest ? 1.5 : 0)
    + (recent.has(id) ? 1 : 0);
  const second = order.filter((id) => id !== first).reduce((best, id) => (cost(id) < cost(best) ? id : best));
  // Swap sides now and then, so the higher song isn't always on the same one
  return duels.length % 2 ? [second, first] : [first, second];
}

/** The levels on the way to a good order, by share of the picks needed. The last one never ends. */
const LEVELS = [
  { from: 0, name: 'Sound check' },
  { from: 0.25, name: 'Support act' },
  { from: 0.5, name: 'Main stage' },
  { from: 0.75, name: 'Headliner' },
  { from: 1, name: 'Encore' },
];
export const LEVELS_TO_ENCORE = LEVELS.length - 1;
export function faceOffLevel(done: number, needed: number): { level: number; name: string } {
  const share = needed > 0 ? done / needed : 0;
  const level = LEVELS.reduce((best, l, i) => (share >= l.from ? i : best), 0);
  return { level, name: LEVELS[level].name };
}

export interface PickOutcome {
  /** Rank before and after the pick */
  winner: [number, number];
  loser: [number, number];
  /** Something worth shouting about, or null */
  callout: string | null;
}

/** What one pick did, for the moment after it's made. `duels` includes the new one, last. */
export function pickOutcome(ids: string[], duels: Duel[]): PickOutcome {
  const duel = duels[duels.length - 1];
  const before = rankByDuels(ids, duels.slice(0, -1));
  const after = rankByDuels(ids, duels);
  const ranks = (id: string): [number, number] => [before.indexOf(id) + 1, after.indexOf(id) + 1];
  const winner = ranks(duel.winner);
  const loser = ranks(duel.loser);

  const needed = picksNeeded(ids);
  const done = countingDuels(ids, duels).length;
  const level = faceOffLevel(done, needed);
  let streak = 0;
  for (const d of [...duels].reverse()) {
    if (d.winner !== duel.winner && d.loser !== duel.winner) continue;
    if (d.draw || d.winner !== duel.winner) break;
    streak += 1;
  }

  let callout: string | null = null;
  if (level.level > faceOffLevel(done - 1, needed).level) callout = `${level.name}!`;
  else if (duel.draw) callout = 'Dead heat!';
  // Early on nearly every win jumps the list, so these wait until places mean something
  else if (level.level > 0 && winner[1] === 1 && winner[0] !== 1) callout = 'New number 1!';
  else if (level.level > 0 && ids.length > TEN && winner[0] > TEN && winner[1] <= TEN) callout = 'Into your ten!';
  else if (winner[0] - loser[0] >= 5) callout = 'Upset!';
  else if (streak >= 3) callout = `${streak} in a row!`;
  return { winner, loser, callout };
}
