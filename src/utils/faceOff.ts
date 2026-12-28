import { TEN } from './explorerList';
import type { RuleBook } from './faceOffRules';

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

/** How firmly a song is held to the middle until its results say otherwise, so one lucky win isn't everything */
const HOLD = 0.35;
const NONE: ReadonlySet<string> = new Set();

const pairKey = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);

/**
 * Each song's weight: they all start level, pushed up by wins and down by losses. A win over a song with more weight
 * pushes harder than one over a song with less. (A Bradley-Terry fit.) Where a song sits in the list has no say:
 * that's mostly the order they were added in, and it used to cost a song that started last up to 20 places.
 * A song taken out of the list still counts as someone the others beat or lost to.
 */
export function weights(ids: string[], duels: Duel[]): Map<string, number> {
  const played = countingDuels(ids, duels);
  const everyone = [...new Set([...ids, ...played.flatMap((d) => [d.winner, d.loser])])];
  const place = new Map(everyone.map((id, i) => [id, i]));
  const games = played.map((d) => ({ a: place.get(d.winner)!, b: place.get(d.loser)!, score: d.draw ? 0.5 : 1 }));
  const w = everyone.map(() => 0);
  // One song at a time (Newton steps), a few passes over the list; it settles quickly
  const mine: { other: number; score: number }[][] = everyone.map(() => []);
  for (const { a, b, score } of games) {
    mine[a].push({ other: b, score });
    mine[b].push({ other: a, score: 1 - score });
  }
  for (let pass = 0; pass < 30; pass++) {
    for (let i = 0; i < w.length; i++) {
      let slope = -HOLD * w[i];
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

/**
 * The order the results point to. Locked songs, and ones with no results yet, stay at the number they're at, and the
 * rest are sorted around them. Songs level on weight keep the order they were in. With rules, they then choose the ten.
 */
export function rankByDuels(ids: string[], duels: Duel[], locked: ReadonlySet<string> = NONE, rules?: RuleBook): string[] {
  const w = weights(ids, duels);
  const played = new Set(countingDuels(ids, duels).flatMap((d) => [d.winner, d.loser]));
  const moves = (id: string) => played.has(id) && !locked.has(id);
  const sorted = ids.filter(moves).sort((a, b) => w.get(b)! - w.get(a)!);
  let next = 0;
  const ranking = ids.map((id) => (moves(id) ? sorted[next++] : id));
  return rules ? rules.arrange(ranking, locked) : ranking;
}

/**
 * Picks it takes before the order is worth trusting: two for every song in the list, so each plays about four
 * times. In simulations from a random order that found about 8 of someone's real top ten in a list of 25, and
 * 7 or 8 in a list of 40. More picks keep improving it.
 */
export const picksNeeded = (ids: string[]) => ids.length * 2;

/**
 * The results the order is worked out from: still counting, and with at least one song in the list. A game against a
 * song that has since been taken out was still played, so taking one out never loses progress.
 */
export function countingDuels(ids: string[], duels: Duel[]): Duel[] {
  const inList = new Set(ids);
  return duels.filter((d) => d.counts && (inList.has(d.winner) || inList.has(d.loser)));
}

/** A number from 0 to 1 that's always the same for the same text: a coin toss that doesn't change when the page redraws */
function toss(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Every song plays this often before the close calls take over */
const PLAY_ALL = 2;
/** How far from mattering to count a song whose results can't change the ten, because of a rule */
const NO_CHANCE = 3;
/** After that, a song with fewer than about this share of the average number of games gets the next one */
const CATCH_UP = 0.5;

/**
 * Who meets next, for as long as they want to keep going. First every song gets a couple of games (songs added
 * later go to the front of the queue). After that it favours songs close to the line under number 10 and ones
 * that have played least, since that's where another answer tells us most, but nobody is left too far behind: a
 * song that lost its first two games gets more chances. In simulations that found the same ten and put the rest of
 * the list in better order. The opponent is whoever has the
 * closest weight, leaning away from pairs that have met before. Locked songs sit out, and level ones are drawn at
 * random, so neighbours in the list don't keep meeting. With rules on, the close calls are the ones that decide who
 * makes the ten under them: two songs by one artist, say.
 */
export function nextPair(ids: string[], duels: Duel[], locked: ReadonlySet<string> = NONE, rules?: RuleBook): [string, string] | null {
  const open = ids.filter((id) => !locked.has(id));
  if (open.length < 2) return null;
  const w = weights(ids, duels);
  const draw = new Map(open.map((id) => [id, toss(`${id} ${duels.length}`)]));
  const order = [...open].sort((a, b) => draw.get(a)! - draw.get(b)!);
  const weight = (id: string) => w.get(id)!;

  const games = new Map<string, number>();
  for (const d of countingDuels(ids, duels)) {
    for (const id of [d.winner, d.loser]) games.set(id, (games.get(id) ?? 0) + 1);
  }
  const played = (id: string) => games.get(id) ?? 0;
  const met = new Map<string, number>();
  for (const d of duels) met.set(pairKey(d.winner, d.loser), (met.get(pairKey(d.winner, d.loser)) ?? 0) + 1);
  // Not the same song several times in a row
  const recent = new Set(duels.slice(-Math.min(3, Math.floor(open.length / 4))).flatMap((d) => [d.winner, d.loser]));

  const fewest = Math.min(...order.map(played));
  const average = order.reduce((sum, id) => sum + played(id), 0) / order.length;
  let first: string;
  if (fewest < PLAY_ALL || fewest < average * CATCH_UP - 0.5) {
    first = order.find((id) => played(id) === fewest)!;
  } else {
    // Spots in the ten that aren't taken by a locked song
    const spots = ids.slice(0, TEN).filter((id) => !locked.has(id)).length;
    const best = [...order].sort((a, b) => weight(b) - weight(a));
    const line = spots > 0 && best.length > spots ? (weight(best[spots - 1]) + weight(best[spots])) / 2 : null;
    const ruled = rules?.distance(ids, best, locked, weight);
    const fromLine = (id: string) => (ruled ? ruled(id) ?? NO_CHANCE : line === null ? 0 : Math.abs(weight(id) - line));
    const interest = (id: string) => -fromLine(id) - Math.log(1 + played(id));
    const rested = order.filter((id) => !recent.has(id));
    first = (rested.length > 0 ? rested : order).reduce((best, id) => (interest(id) > interest(best) ? id : best));
  }
  const cost = (id: string) =>
    Math.abs(weight(id) - weight(first))
    + 3 * (met.get(pairKey(first, id)) ?? 0)
    + (fewest < PLAY_ALL && played(id) > fewest ? 1.5 : 0)
    + (recent.has(id) ? 1 : 0)
    + 0.2 * draw.get(id)!;
  const second = order.filter((id) => id !== first).reduce((best, id) => (cost(id) < cost(best) ? id : best));
  // Swap sides now and then, so the higher song isn't always on the same one
  return duels.length % 2 ? [second, first] : [first, second];
}

/** Losses in a row before a song is offered up to take out, and again after this many more */
const LOSING_RUN = 3;

/**
 * How many games in a row the loser of the last pick has lost, when it's time to ask whether to take it out of the
 * list: at each third one, and only for a song below the ten in a list with more than ten.
 */
export function losingRun(ids: string[], duels: Duel[], locked: ReadonlySet<string> = NONE, rules?: RuleBook): number | null {
  const last = duels.at(-1);
  if (!last || last.draw || ids.length <= TEN || locked.has(last.loser)) return null;
  let run = 0;
  for (const d of [...duels].reverse()) {
    if (!d.counts || (d.winner !== last.loser && d.loser !== last.loser)) continue;
    if (d.draw || d.loser !== last.loser) break;
    run += 1;
  }
  if (run === 0 || run % LOSING_RUN !== 0) return null;
  // Below the ten on its results as well as under the rules, so a song isn't offered up only because its artist has a better one
  const below = (order: string[]) => order.indexOf(last.loser) >= TEN;
  return below(rankByDuels(ids, duels, locked)) && below(rankByDuels(ids, duels, locked, rules)) ? run : null;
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

/** How far ahead on weight the loser has to have been for an upset */
const UPSET_LEAD = 0.5;

/**
 * Whether the last pick was a real surprise: both songs already had a couple of results, and those put the loser well
 * ahead. Before that a song's number is mostly where it started in the list, so beating a higher one means nothing.
 */
function isUpset(ids: string[], duels: Duel[], placesApart: number): boolean {
  const { winner, loser } = duels[duels.length - 1];
  if (placesApart < 5) return false;
  const earlier = countingDuels(ids, duels.slice(0, -1));
  const known = (id: string) => earlier.filter((d) => d.winner === id || d.loser === id).length >= PLAY_ALL;
  const w = weights(ids, earlier);
  return known(winner) && known(loser) && w.get(loser)! - w.get(winner)! >= UPSET_LEAD;
}

/** Cheers for the winner when nothing bigger happened. Short, and true of any song: nothing about where it sits */
export const CHEERS = [
  'Banger!', 'Ripper!', 'What a tune!', 'Pure gold!', 'Belter!', 'Crowd goes wild!', 'Unreal!', 'Goosebumps!',
  'Turn it up!', 'Certified hit!', 'Too good!', 'Absolute heat!', 'Anthem!', 'Chef\'s kiss!', 'Magnificent!', 'Iconic!',
];
/** The share of picks that get one: plenty while the songs are still on their first games, then now and then */
const CHEER_EARLY = 0.5;
const CHEER_LATER = 0.15;

/** A cheer for this pick, or null. Always the same one for the same pick, and rarely the same one twice running */
function cheerFor(duels: Duel[], early: boolean): string | null {
  if (toss(`${duels[duels.length - 1].id} cheer`) >= (early ? CHEER_EARLY : CHEER_LATER)) return null;
  const start = Math.floor(toss(duels[0].id) * CHEERS.length);
  return CHEERS[(start + duels.length * 5) % CHEERS.length];
}

export interface PickOutcome {
  /** Rank before and after the pick */
  winner: [number, number];
  loser: [number, number];
  /** Something worth shouting about, or null */
  callout: string | null;
}

/** What one pick did, for the moment after it's made: places are on results alone, before any rules. `duels` includes the new one, last. */
export function pickOutcome(ids: string[], duels: Duel[], locked: ReadonlySet<string> = NONE, rules?: RuleBook): PickOutcome {
  const duel = duels[duels.length - 1];
  const before = rankByDuels(ids, duels.slice(0, -1), locked);
  const after = rankByDuels(ids, duels, locked);
  /** Where the winner ends up once the rules have had their say, so nothing is called out that My order won't show */
  const ruled = rules ? rules.arrange(after, locked).indexOf(duel.winner) + 1 : after.indexOf(duel.winner) + 1;
  const ranks = (id: string): [number, number] => [before.indexOf(id) + 1, after.indexOf(id) + 1];
  const winner = ranks(duel.winner);
  const loser = ranks(duel.loser);

  const open = ids.filter((id) => !locked.has(id));
  const needed = picksNeeded(open);
  const done = countingDuels(open, duels).length;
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
  else if (level.level > 0 && winner[1] === 1 && winner[0] !== 1 && ruled === 1) callout = 'New number 1!';
  else if (level.level > 0 && ids.length > TEN && winner[0] > TEN && winner[1] <= TEN && ruled <= TEN) callout = 'Into your ten!';
  else if (isUpset(ids, duels, winner[0] - loser[0])) callout = 'Upset!';
  else if (streak >= 3) callout = `${streak} in a row!`;
  else callout = cheerFor(duels, done <= open.length);
  return { winner, loser, callout };
}
