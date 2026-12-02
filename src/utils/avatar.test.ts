import { describe, expect, it } from 'vitest';
import { avatarInitials, fallbackAvatar, nameHash, newAvatarPath, AVATAR_WATERS } from './avatar';

describe('avatarInitials', () => {
  it('uses the first and last word', () => {
    expect(avatarInitials('Sam Lee')).toBe('SL');
    expect(avatarInitials('mary jane van dyke')).toBe('MD');
  });
  it('uses one letter for one word', () => {
    expect(avatarInitials('Carl')).toBe('C');
    expect(avatarInitials('  zoë ')).toBe('Z');
  });
  it('copes with emoji and blanks', () => {
    expect(avatarInitials('🎸 Rocker')).toBe('🎸R');
    expect(avatarInitials('   ')).toBe('?');
  });
});

describe('fallbackAvatar', () => {
  it('is the same for the same name on every device', () => {
    expect(fallbackAvatar('Sam Lee')).toEqual(fallbackAvatar('sam lee '));
    expect(nameHash('Sam')).toBe(nameHash('sam'));
  });
  it('spreads names across the water colours', () => {
    const names = ['Carl', 'Sam', 'Alex', 'Jo', 'Priya', 'Tom', 'Mia', 'Ben', 'Zara', 'Lou', 'Kim', 'Raf'];
    const used = new Set(names.map((n) => fallbackAvatar(n).water));
    expect(used.size).toBeGreaterThanOrEqual(5);
    for (const n of names) expect(AVATAR_WATERS).toContain(fallbackAvatar(n).water);
  });
});

describe('newAvatarPath', () => {
  it('stays inside the mate folder with a name the database accepts', () => {
    const id = '3f2b8c1e-1234-4abc-9def-0123456789ab';
    const path = newAvatarPath(id, 'webp');
    expect(path).toMatch(new RegExp(`^${id}/[A-Za-z0-9_-]{1,64}\\.(webp|jpg|png)$`));
    expect(newAvatarPath(id, 'webp')).not.toBe(path);
  });
});
