import { describe, expect, it } from 'vitest';
import { planPush, reminderFor, reminderKey, reminderMinutes, seenKey, tipLine, type PlanMember, type PlanResult } from '../../supabase/functions/_shared/pushPlan';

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

describe('the reminder an hour before', () => {
  const start = Date.parse('2027-01-23T01:00:00Z');
  const before = (minutes: number) => start - minutes * 60_000;

  it('only goes out in its window, and not once songs are in', () => {
    expect(reminderMinutes(start, before(61), 0)).toBeNull();
    expect(reminderMinutes(start, before(60), 0)).toBe(60);
    expect(reminderMinutes(start, before(20), 0)).toBe(20);
    expect(reminderMinutes(start, before(19), 0)).toBeNull();
    expect(reminderMinutes(start, before(-5), 0)).toBeNull();
    expect(reminderMinutes(start, before(60), 1)).toBeNull();
    expect(reminderMinutes(NaN, before(60), 0)).toBeNull();
    expect(reminderKey(start)).toBe('reminder:2027-01-23T01:00:00.000Z');
  });

  it('tells each phone what is left to do', () => {
    const votes = (n: number) => Array.from({ length: n }, () => ({}));
    const sam = { id: 'sam', name: 'Sam', userId: 'u1', ownerId: 'u1', winnerSongId: null, votes: votes(7) };
    const jo = { id: 'jo', name: 'Jo', ownerId: 'u1', winnerSongId: 's1', votes: votes(9) };
    const alex = { id: 'alex', name: 'Alex', ownerId: 'u2', winnerSongId: null, votes: votes(0) };
    const done = { ...sam, winnerSongId: 's1', votes: votes(10) };
    expect(reminderFor(sam, [sam, alex], 58)).toEqual({
      title: 'The countdown starts in about an hour',
      body: 'Sam, you still need 3 more songs and a winner tip. Picks lock when it starts.',
    });
    expect(reminderFor(sam, [sam, jo, alex], 58).body).toContain('Jo isn’t finished either.');
    expect(reminderFor(done, [done, jo, alex], 58).body).toBe('Jo isn’t finished yet. Picks lock when it starts.');
    expect(reminderFor(done, [done, alex], 58).body).toBe('Your picks are all in.');
    expect(reminderFor(jo, [sam, jo], 58).body).toBe('Jo, you still need 1 more song. Picks lock when it starts.');
    expect(reminderFor(undefined, [sam], 30).title).toBe('The countdown starts in 30 minutes');
  });
});
