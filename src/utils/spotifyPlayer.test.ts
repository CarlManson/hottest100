import { describe, expect, it } from 'vitest';
import { canSaveInPlayer } from './spotifyPlayer';

describe('canSaveInPlayer', () => {
  it('is on for Chrome and browsers built on it', () => {
    expect(canSaveInPlayer('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36')).toBe(true);
    expect(canSaveInPlayer('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0')).toBe(true);
  });
  it('is off for Safari, Chrome on an iPhone, and Firefox', () => {
    expect(canSaveInPlayer('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')).toBe(false);
    expect(canSaveInPlayer('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1')).toBe(false);
    expect(canSaveInPlayer('Mozilla/5.0 (Android 14; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0')).toBe(false);
  });
});
