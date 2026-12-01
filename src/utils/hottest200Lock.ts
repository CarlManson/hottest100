import type { CountdownResult } from '../types';

/** The Hottest 200 stays locked until every Hottest 100 spot (1-100) has a song */
export const HOTTEST_100_SIZE = 100;

export const isHottest100Complete = (countdownResults: CountdownResult[]): boolean =>
  countdownResults.length >= HOTTEST_100_SIZE;

/** What the app shows of the Hottest 200: nothing at all until the Hottest 100 is complete */
export const unlockedHottest200 = (
  countdownResults: CountdownResult[],
  hottest200Results: CountdownResult[]
): CountdownResult[] => (isHottest100Complete(countdownResults) ? hottest200Results : []);

export const HOTTEST_200_LOCKED_MESSAGE = 'The Hottest 200 opens once all 100 Hottest 100 songs are in.';
