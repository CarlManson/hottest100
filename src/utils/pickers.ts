import type { FamilyMember } from '../types';

/** Which mates have each song in their top 10, by song id */
export function pickersBySong(members: FamilyMember[]): Map<string, FamilyMember[]> {
  const bySong = new Map<string, FamilyMember[]>();
  for (const member of members) {
    for (const vote of member.votes) {
      const list = bySong.get(vote.songId);
      if (list) list.push(member);
      else bySong.set(vote.songId, [member]);
    }
  }
  return bySong;
}
