import { describe, expect, it } from 'vitest';
import { findGroup, findGroups, groupSlug, groupsLabel, membersInGroup, membersInGroups, hiddenMateIds, parseGroupKeys, publicSeason } from './groups';
import { getLeaderboard } from './scoring';
import type { FamilyMember, Group, MemberProfile } from '../types';

const member = (id: string, songIds: string[]): FamilyMember => ({
  id,
  name: id,
  votes: songIds.map((songId, i) => ({ songId, rank: i + 1 })),
});

const members = [member('alex', ['a']), member('sam', ['b']), member('jo', ['c'])];
const family: Group = { id: 'g1', name: 'The Fair Family!', memberIds: ['sam', 'jo'] };

describe('groups', () => {
  it('slugs names for shareable links', () => {
    expect(groupSlug('The Fair Family!')).toBe('the-fair-family');
    expect(groupSlug('  Work  Colleagues ')).toBe('work-colleagues');
  });

  it('finds a group by slug or id, and falls back to everyone', () => {
    expect(findGroup([family], 'the-fair-family')).toBe(family);
    expect(findGroup([family], 'g1')).toBe(family);
    expect(findGroup([family], 'deleted-group')).toBeNull();
    expect(findGroup([family], null)).toBeNull();
  });

  it('filters members, with null meaning all members', () => {
    expect(membersInGroup(members, null)).toHaveLength(3);
    expect(membersInGroup(members, family).map(m => m.id)).toEqual(['sam', 'jo']);
  });

  it('ranks within the group without changing anyone’s score', () => {
    const results = [{ songId: 'a', position: 1 }, { songId: 'b', position: 50 }, { songId: 'c', position: 90 }];
    const overall = getLeaderboard(members, results, []);
    const inGroup = getLeaderboard(membersInGroup(members, family), results, []);
    expect(overall[0].member.id).toBe('alex');
    expect(inGroup.map(e => e.member.id)).toEqual(['sam', 'jo']);
    expect(inGroup[0].score).toBe(overall.find(e => e.member.id === 'sam')!.score);
  });

  describe('several parties', () => {
    const work: Group = { id: 'g2', name: 'Work', memberIds: ['alex', 'jo'] };
    const crew: Group = { id: 'g3', name: 'Crew', memberIds: ['jo'] };

    it('reads comma-separated keys from a link', () => {
      expect(parseGroupKeys('work, the-fair-family,,work')).toEqual(['work', 'the-fair-family']);
      expect(parseGroupKeys('')).toEqual([]);
      expect(parseGroupKeys(null)).toEqual([]);
    });

    it('finds each named party and skips unknown ones', () => {
      expect(findGroups([family, work, crew], ['work', 'gone', 'g1'])).toEqual([family, work]);
      expect(findGroups([family, work], [])).toEqual([]);
    });

    it('shows anyone in any party, each once', () => {
      expect(membersInGroups(members, [family, work]).map(m => m.id)).toEqual(['alex', 'sam', 'jo']);
      expect(membersInGroups(members, [work, crew]).map(m => m.id)).toEqual(['alex', 'jo']);
      expect(membersInGroups(members, [])).toHaveLength(3);
    });

    it('names the selection', () => {
      expect(groupsLabel([])).toBe('All members');
      expect(groupsLabel([work])).toBe('Work');
      expect(groupsLabel([work, crew])).toBe('Work + Crew');
      expect(groupsLabel([family, work, crew])).toBe('3 parties');
    });
  });
});

describe('hidden parties', () => {
  const secret: Group = { id: 'g9', name: 'Secret', memberIds: ['alex', 'sam'], hidden: true };

  it('hides only mates who are in no visible party', () => {
    expect([...hiddenMateIds([secret, family])]).toEqual(['alex']);
    expect([...hiddenMateIds([family])]).toEqual([]);
  });

  it('keeps hidden parties and their mates out of the public archive', () => {
    const profile = (familyMemberId: string) => ({ familyMemberId }) as MemberProfile;
    const season = publicSeason({
      songs: [], countdownResults: [], hottest200Results: [],
      familyMembers: members, profiles: [profile('alex'), profile('jo')], groups: [secret, family],
    });
    expect(season.familyMembers.map(m => m.id)).toEqual(['sam', 'jo']);
    expect(season.profiles.map(p => p.familyMemberId)).toEqual(['jo']);
    expect(season.groups).toEqual([family]);
  });
});
