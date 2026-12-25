import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Just enough of an <audio> to follow where each clip starts */
class FakeAudio {
  static last: FakeAudio;
  currentTime = 0;
  duration = 30;
  ended = false;
  private url = '';
  private on: Record<string, (() => void)[]> = {};
  constructor() { FakeAudio.last = this; }
  get src() { return this.url; }
  set src(url: string) { this.url = url; this.currentTime = 0; this.ended = false; }
  addEventListener(type: string, run: () => void) { (this.on[type] ??= []).push(run); }
  fire(type: string) { this.on[type]?.forEach((run) => run()); }
  play() { this.fire('playing'); return Promise.resolve(); }
  pause() { this.fire('pause'); }
  /** The clip loads, then plays up to here */
  playTo(time: number) { this.fire('loadedmetadata'); const from = this.currentTime; this.currentTime = time; this.fire('timeupdate'); return from; }
}

let player: typeof import('./previewPlayer');
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('Audio', FakeAudio);
  player = await import('./previewPlayer');
});

describe('going back and forth between two clips', () => {
  it('starts over each time by default', () => {
    player.playPreview('a');
    FakeAudio.last.playTo(12);
    player.playPreview('b');
    player.playPreview('a');
    expect(FakeAudio.last.playTo(13)).toBe(0);
  });

  it('picks each one up where it left off with keepPlaces, paused first or not', () => {
    player.keepPlaces();
    player.playPreview('a');
    FakeAudio.last.playTo(12);
    player.togglePreview('a');
    player.togglePreview('b');
    expect(FakeAudio.last.playTo(7)).toBe(0);
    player.togglePreview('a');
    expect(FakeAudio.last.playTo(15)).toBe(12);
    player.togglePreview('b');
    expect(FakeAudio.last.playTo(9)).toBe(7);
  });

  it('remembers a place even if the clip never got to load', () => {
    player.keepPlaces();
    player.playPreview('a');
    FakeAudio.last.playTo(12);
    player.playPreview('b');
    player.playPreview('a'); // still loading
    player.playPreview('b');
    player.playPreview('a');
    expect(FakeAudio.last.playTo(13)).toBe(12);
  });

  it('starts over after a clip finishes, and for the next pair', () => {
    const stop = player.keepPlaces();
    player.playPreview('a');
    FakeAudio.last.playTo(30);
    FakeAudio.last.ended = true;
    player.playPreview('b');
    FakeAudio.last.playTo(5);
    player.playPreview('a');
    expect(FakeAudio.last.playTo(6)).toBe(0);
    stop();
    player.playPreview('b');
    expect(FakeAudio.last.playTo(1)).toBe(0);
  });
});
