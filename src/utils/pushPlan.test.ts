import { describe, expect, it } from 'vitest';
import { planPush, seenKey, tipLine, type PlanMember, type PlanResult } from '../../supabase/functions/_shared/pushPlan';

const songs = Array.from({ length: 30 }, (_, i) => ({ id: `s${i + 1}`, title: `Song ${i + 1}`, artist: 'Band' }));
const members: PlanMember[] = [
  { id: 'cam', name: 'Cam', winnerSongId: 's1', votes: [{ songId: 's5', rank: 3 }] },
  { id: 'lolly', name: 'Lolly', votes: [{ songId: 's5', rank: 1 }, { songId: 's9', rank: 2 }] },
];
// Songs at #100 down to #(101 - n), song sN at position 101 - N
const h100 = (n: number): PlanResult[] =>
  Array.from({ length: n }, (_, i) => ({ songId: `s${i + 1}`, position: 100 - i, type: 'hottest100' as const }));
const seen = (results: PlanResult[], extra: string[] = []) => new Set([...results.map(seenKey), ...extra]);

describe('planPush', () => {
  it('sends the start alert with the first song', () => {
    const plan = planPush(h100(1), songs, members, new Set());
    expect(plan.messages.map((m) => m.key)).toEqual(['start']);
    expect(plan.silentKeys).toEqual(['seen:hottest100:s1']);
  });

  it('tells each mate their own pick, once', () => {
    const results = h100(5);
    const plan = planPush(results, songs, members, seen(results.slice(0, 4), ['start']));
    const picks = plan.messages.filter((m) => m.key.startsWith('pick:'));
    expect(picks.map((m) => m.to)).toEqual([['cam'], ['lolly']]);
    expect(picks[1].body).toBe('#96 Song 5 - Band\nYou had it at #1.');
    expect(planPush(results, songs, members, seen(results, ['start'])).messages).toEqual([]);
  });

  it('sends a batch every 10 songs', () => {
    const results = h100(10);
    const plan = planPush(results, songs, members, seen(results.slice(0, 9), ['start']));
    const batch = plan.messages.find((m) => m.key === 'batch:hottest100:10');
    expect(batch?.title).toBe('Songs #100 to #91 are in');
    expect(batch?.body.split('\n')).toHaveLength(10);
  });

  it('leaves mates in hidden parties out of the tips everyone gets', () => {
    const winner: PlanResult[] = [{ songId: 's1', position: 1, type: 'hottest100' }];
    expect(tipLine(winner, members)).toContain('Cam');
    expect(tipLine(winner, members.map((m) => ({ ...m, hidden: m.id === 'cam' })))).not.toContain('Cam');
  });

  it('stays quiet on a bulk load but remembers it', () => {
    const results = h100(25);
    const plan = planPush(results, songs, members, new Set());
    expect(plan.messages).toEqual([]);
    expect(plan.silentKeys).toContain('start');
    expect(plan.silentKeys).toContain('batch:hottest100:20');
  });

  it('starts over when the log is from an earlier season', () => {
    const plan = planPush(h100(1), songs, members, new Set(['seen:hottest100:old-song', 'start']));
    expect(plan.wipeLog).toBe(true);
    expect(plan.messages.map((m) => m.key)).toEqual(['start']);
  });

  it('says whose tips landed when #1 lands', () => {
    const results: PlanResult[] = Array.from({ length: 10 }, (_, i) => ({ songId: `s${i + 1}`, position: i + 1, type: 'hottest100' }));
    const plan = planPush(results, songs, members, seen(results.slice(1), ['start']));
    const batch = plan.messages.find((m) => m.key.startsWith('batch:'));
    expect(batch?.body.split('\n').pop()).toBe('Tips that landed: Cam +50 (#1)');
  });
});
