/**
 * Fill the three podium steps from a ranked list, so ties never leave a step empty.
 *
 * Ranks are shared on a tie (1, 1, 3), so filling steps by rank number would leave the
 * 2nd step blank. Instead the steps take the top three people in order: step 1 the first,
 * step 2 the second, step 3 the third plus anyone tied with them. Each step keeps the
 * person's real (shared) rank, which sets its colour, height and number, so a tie for 1st
 * shows two gold steps and the next mate sits on bronze with a 3.
 *
 * Only mates with points go on the podium. Same rules in tv/index.html (old-TV page).
 */
export interface PodiumStep<T> {
  /** Finishing slot, 1-3: which step this is (the middle step is 1) */
  slot: 1 | 2 | 3;
  /** The shared rank of everyone on this step */
  rank: number;
  entries: T[];
  /** Someone on another step has the same rank */
  sharedRank: boolean;
}

export function podiumSteps<T extends { score: number; rank: number }>(entries: T[]): PodiumStep<T>[] {
  const scored = entries.filter((e) => e.score > 0 && e.rank <= 3).sort((a, b) => a.rank - b.rank);
  const steps: PodiumStep<T>[] = [];
  scored.forEach((e, i) => {
    if (i < 3) steps.push({ slot: (i + 1) as 1 | 2 | 3, rank: e.rank, entries: [e], sharedRank: false });
    // A fourth or later mate only reaches here when tied with the third: they share the 3rd step
    else steps[2].entries.push(e);
  });
  for (const s of steps) s.sharedRank = steps.some((o) => o !== s && o.rank === s.rank);
  return steps;
}

/** Display order across the stage: 2nd step, 1st step, 3rd step */
export const PODIUM_DISPLAY_SLOTS = [2, 1, 3] as const;
