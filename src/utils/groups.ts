import type { Archive, FamilyMember, Group } from '../types';

/** The database's "needs to be in at least one party" message (supabase-require-party.sql), or the fallback */
export function partyErrorMessage(err: unknown, fallback: string): string {
  const message = (err as { message?: string } | null)?.message ?? '';
  return /at least one party/.test(message) ? message : fallback;
}

export const groupSlug = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Finds a group by slug (used in links) or id; null means "All members" */
export function findGroup(groups: Group[], key: string | null): Group | null {
  if (!key) return null;
  return groups.find(g => groupSlug(g.name) === key || g.id === key) ?? null;
}

export function membersInGroup(members: FamilyMember[], group: Group | null): FamilyMember[] {
  if (!group) return members;
  const ids = new Set(group.memberIds);
  return members.filter(m => ids.has(m.id));
}

/** Splits a `?group=` value ("a,b") into keys; empty means "All members" */
export function parseGroupKeys(raw: string | null): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(',').map(k => k.trim()).filter(Boolean))];
}

/** Finds every group named by the keys (slugs or ids), in the groups' own order */
export function findGroups(groups: Group[], keys: string[]): Group[] {
  if (keys.length === 0) return [];
  return groups.filter(g => keys.includes(groupSlug(g.name)) || keys.includes(g.id));
}

/** Members in any of the groups, each once; no groups means all members */
export function membersInGroups(members: FamilyMember[], groups: Group[]): FamilyMember[] {
  if (groups.length === 0) return members;
  const ids = new Set(groups.flatMap(g => g.memberIds));
  return members.filter(m => ids.has(m.id));
}

/** Mates in a hidden party and in no visible one: nobody outside their hidden parties sees them */
export function hiddenMateIds(groups: Group[]): Set<string> {
  const visible = new Set(groups.filter(g => !g.hidden).flatMap(g => g.memberIds));
  return new Set(groups.filter(g => g.hidden).flatMap(g => g.memberIds).filter(id => !visible.has(id)));
}

/** A season as anyone may see it: no hidden parties, and none of the mates only they have */
export function publicSeason(data: Archive['data']): Archive['data'] {
  const groups = data.groups ?? [];
  const hidden = hiddenMateIds(groups);
  return {
    ...data,
    familyMembers: data.familyMembers.filter(m => !hidden.has(m.id)),
    profiles: data.profiles.filter(p => !hidden.has(p.familyMemberId)),
    groups: groups.filter(g => !g.hidden),
  };
}

/** "Work", "Work + Family", or "3 parties" */
export function groupsLabel(groups: Group[], withEmoji = true): string {
  if (groups.length === 0) return 'All members';
  const name = (g: Group) => (withEmoji && g.emoji ? `${g.emoji} ${g.name}` : g.name);
  if (groups.length <= 2) return groups.map(name).join(' + ');
  return `${groups.length} parties`;
}
