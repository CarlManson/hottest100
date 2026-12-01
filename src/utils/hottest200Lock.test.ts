import { describe, expect, it } from 'vitest';
import { isHottest100Complete, unlockedHottest200 } from './hottest200Lock';

const results = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ songId: `s${from + i}`, position: from + i }));

describe('hottest200Lock', () => {
  it('keeps the Hottest 200 hidden until all 100 are in', () => {
    const h200 = results(101, 110);
    expect(isHottest100Complete(results(2, 100))).toBe(false);
    expect(unlockedHottest200(results(2, 100), h200)).toEqual([]);
    expect(unlockedHottest200([], h200)).toEqual([]);
  });

  it('opens the Hottest 200 once #1 is in', () => {
    const h200 = results(101, 110);
    expect(isHottest100Complete(results(1, 100))).toBe(true);
    expect(unlockedHottest200(results(1, 100), h200)).toBe(h200);
  });
});
