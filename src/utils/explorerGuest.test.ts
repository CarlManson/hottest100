import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetGuest, hasGuestData, isWaiting, joinLists, readGuestDuels, readGuestList, setWaiting, writeGuestList } from './explorerGuest';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  });
});

describe('Explorer without a login', () => {
  it('keeps the list until it is forgotten', () => {
    expect(hasGuestData()).toBe(false);
    writeGuestList({ songs: ['a', 'b'], cut: ['c'], locked: ['b'] });
    expect(readGuestList()).toEqual({ songs: ['a', 'b'], cut: ['c'], locked: ['b'] });
    expect(hasGuestData()).toBe(true);
    forgetGuest('list');
    expect(readGuestList()).toEqual({ songs: [], cut: [] });
  });

  it('starts empty when what was kept is damaged', () => {
    store.set('hottest100_explorer_list', '{oops');
    store.set('hottest100_explorer_duels', '[null,{"id":1}]');
    expect(readGuestList()).toEqual({ songs: [], cut: [] });
    expect(readGuestDuels()).toEqual([]);
  });

  it('joins an account list without reordering or doubling it', () => {
    const guest = { songs: ['b', 'c'], cut: ['x', 'a'] };
    expect(joinLists({ songs: [], cut: [] }, guest)).toBe(guest);
    expect(joinLists({ songs: ['a', 'b'], cut: ['y'] }, guest)).toEqual({ songs: ['a', 'b', 'c'], cut: ['x', 'y'] });
  });

  it('keeps waiting Face-off picks apart for each login', () => {
    setWaiting(null, true);
    expect([isWaiting(null), isWaiting('sam')]).toEqual([true, false]);
  });
});
