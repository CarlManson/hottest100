import { describe, it, expect } from 'vitest';
import { formatTimeUntil } from './songsRelease';

const m = 60000;
describe('formatTimeUntil', () => {
  it('shows days, hours and minutes', () => {
    expect(formatTimeUntil((1440 + 4 * 60 + 12) * m)).toBe('1d 4h 12m');
  });
  it('drops leading zero units', () => {
    expect(formatTimeUntil((4 * 60 + 12) * m)).toBe('4h 12m');
    expect(formatTimeUntil(12 * m + 5000)).toBe('12m');
  });
  it('shows <1m in the last minute', () => {
    expect(formatTimeUntil(30000)).toBe('<1m');
  });
});
