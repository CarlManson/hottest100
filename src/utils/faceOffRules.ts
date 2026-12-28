import type { Song } from '../types';
import { TEN } from './explorerList';

/**
 * Optional rules for which songs make the ten in Face-off. They never change what a pick is worth: the picks rank the
 * songs, then the rules choose the ten from that ranking.
 */
export interface FaceOffRules {
  /** Most songs by one artist in the ten; 0 is no limit */
  perArtist: 0 | 1 | 2;
  /** `half`: at least five of the ten. `first`: every Aussie song goes above the rest */
  aussie: 'any' | 'half' | 'first';
  /** Keep Like A Versions out */
  noCovers: boolean;
}

export const NO_RULES: FaceOffRules = { perArtist: 0, aussie: 'any', noCovers: false };
/** How many Aussie songs `half` asks for */
export const AUSSIE_HALF = 5;

export const rulesOn = (rules: FaceOffRules): string[] => [
  ...(rules.perArtist ? [`${rules.perArtist} per artist`] : []),
  ...(rules.aussie === 'half' ? [`At least ${AUSSIE_HALF} Aussie`] : rules.aussie === 'first' ? ['Aussie first'] : []),
  ...(rules.noCovers ? ['No Like A Versions'] : []),
];

/** Everyone credited on a song, so "Drake" and "Drake, Future & Molly Santana" share an artist */
export const artistsOf = (artist: string) => artist.toLowerCase().split(/\s*,\s+|\s+&\s+/).filter(Boolean);
export const isCover = (title: string) => /like a version/i.test(title);

/** Why a song that ranks high enough isn't in the ten */
export type KeptOut = 'artist' | 'aussie' | 'cover';

export interface RuleBook {
  /** The order the rules make of a ranking: their ten, then everything else. Locked songs stay at their number */
  arrange: (ranking: string[], locked: ReadonlySet<string>) => string[];
  /** For a ranking of the songs that aren't locked: how far each one's weight is from the closest call it could change. Null when no result could */
  distance: (ids: string[], ranking: string[], locked: ReadonlySet<string>, weight: (id: string) => number) => (id: string) => number | null;
  /** Songs the ranking put in the ten and the rules kept out */
  keptOut: (ranking: string[], locked: ReadonlySet<string>) => Map<string, KeptOut>;
  /** False when the list doesn't have the songs to keep every rule, so the ten was filled up regardless */
  met: (ranking: string[], locked: ReadonlySet<string>) => boolean;
}

type Facts = { artists: string[]; aussie: boolean; cover: boolean };

/** The rules in a form Face-off can use, or undefined when none are on */
export function ruleBook(rules: FaceOffRules, songById: ReadonlyMap<string, Song>): RuleBook | undefined {
  if (rulesOn(rules).length === 0) return undefined;
  const known = new Map<string, Facts>();
  const facts = (id: string): Facts => {
    let f = known.get(id);
    if (!f) {
      const song = songById.get(id);
      f = { artists: artistsOf(song?.artist ?? id), aussie: !!song?.isAustralian, cover: isCover(song?.title ?? '') };
      known.set(id, f);
    }
    return f;
  };

  /** Chooses the ten. `ids` is the list (for where the locked songs are), `ranking` the rest of the songs, best first */
  const choose = (ids: string[], ranking: string[], locked: ReadonlySet<string>) => {
    const kept = ids.slice(0, TEN).filter((id) => locked.has(id));
    const spots = Math.min(TEN, ids.length) - kept.length;
    const base = rules.aussie === 'first' ? [...ranking.filter((id) => facts(id).aussie), ...ranking.filter((id) => !facts(id).aussie)] : ranking;
    const count = new Map<string, number>();
    const tally = (id: string) => { for (const a of facts(id).artists) count.set(a, (count.get(a) ?? 0) + 1); };
    kept.forEach(tally);
    const full = (id: string) => rules.perArtist > 0 && facts(id).artists.some((a) => (count.get(a) ?? 0) >= rules.perArtist);
    const chosen = new Set<string>();
    const take = (from: string[], upTo: number) => {
      for (const id of from) {
        if (chosen.size >= upTo) break;
        if (chosen.has(id) || (rules.noCovers && facts(id).cover) || full(id)) continue;
        chosen.add(id);
        tally(id);
      }
    };
    const need = rules.aussie === 'half' ? Math.max(0, AUSSIE_HALF - kept.filter((id) => facts(id).aussie).length) : 0;
    take(base.filter((id) => facts(id).aussie), Math.min(need, spots));
    const enoughAussies = chosen.size >= Math.min(need, spots);
    take(base, spots);
    // Whether swapping an Aussie song for another one would break the rule
    const aussies = [...chosen].filter((id) => facts(id).aussie).length;
    const apart = rules.aussie === 'first' || (rules.aussie === 'half' && aussies <= need);
    // Not enough songs that fit: the ten still gets filled, with the best of the rest at the bottom of it
    const extra = base.filter((id) => !chosen.has(id)).slice(0, spots - chosen.size);
    return { base, chosen, extra, full, apart, met: enoughAussies && extra.length === 0 };
  };
  const chooseFrom = (ranking: string[], locked: ReadonlySet<string>) => choose(ranking, ranking.filter((id) => !locked.has(id)), locked);

  const arrange: RuleBook['arrange'] = (ranking, locked) => {
    const { base, chosen, extra } = chooseFrom(ranking, locked);
    const top = [...base.filter((id) => chosen.has(id)), ...extra];
    const inTop = new Set(top);
    const order = [...top, ...base.filter((id) => !inTop.has(id))];
    let next = 0;
    return ranking.map((id) => (locked.has(id) ? id : order[next++]));
  };

  return {
    arrange,
    distance: (ids, ranking, locked, weight) => {
      const { chosen, full, apart } = choose(ids, ranking, locked);
      const lineFor = (group: string[]) => {
        const inside = group.filter((id) => chosen.has(id));
        const outside = group.filter((id) => !chosen.has(id) && !full(id) && !(rules.noCovers && facts(id).cover));
        return inside.length && outside.length ? (weight(inside[inside.length - 1]) + weight(outside[0])) / 2 : null;
      };
      const shared = apart ? null : lineFor(ranking);
      const aussieLine = apart ? lineFor(ranking.filter((id) => facts(id).aussie)) : shared;
      const otherLine = apart ? lineFor(ranking.filter((id) => !facts(id).aussie)) : shared;
      // An artist's songs are treated the same, whichever is ahead (Carl's call): each is measured against the line like
      // any other song, and a close race for the artist's spot counts for both songs in it
      const race = new Map<string, number>();
      for (const id of ranking) {
        if (chosen.has(id) || !full(id) || (rules.noCovers && facts(id).cover)) continue;
        for (const rival of chosen) {
          if (!facts(rival).artists.some((a) => facts(id).artists.includes(a))) continue;
          const gap = Math.abs(weight(rival) - weight(id));
          for (const song of [id, rival]) race.set(song, Math.min(gap, race.get(song) ?? Infinity));
        }
      }
      return (id) => {
        const f = facts(id);
        if (rules.noCovers && f.cover) return null;
        const line = f.aussie ? aussieLine : otherLine;
        const distance = Math.min(line === null ? Infinity : Math.abs(weight(id) - line), race.get(id) ?? Infinity);
        return distance === Infinity ? null : distance;
      };
    },
    keptOut: (ranking, locked) => {
      const { full } = chooseFrom(ranking, locked);
      const ten = new Set(arrange(ranking, locked).slice(0, TEN));
      return new Map(ranking.slice(0, TEN).filter((id) => !ten.has(id)).map((id) => [id, rules.noCovers && facts(id).cover ? 'cover' : full(id) ? 'artist' : 'aussie']));
    },
    met: (ranking, locked) => chooseFrom(ranking, locked).met,
  };
}

const RULES_KEY = 'hottest100_faceoff_rules';
/** Remembered on this device */
export function savedRules(): FaceOffRules {
  try {
    const saved = JSON.parse(localStorage.getItem(RULES_KEY) ?? 'null') as Partial<FaceOffRules> | null;
    return {
      perArtist: saved?.perArtist === 1 || saved?.perArtist === 2 ? saved.perArtist : 0,
      aussie: saved?.aussie === 'half' || saved?.aussie === 'first' ? saved.aussie : 'any',
      noCovers: saved?.noCovers === true,
    };
  } catch { return NO_RULES; }
}
export const saveRules = (rules: FaceOffRules) => { try { localStorage.setItem(RULES_KEY, JSON.stringify(rules)); } catch { /* private browsing */ } };
