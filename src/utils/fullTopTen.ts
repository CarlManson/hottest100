import type { FamilyMember } from '../types';

/** AI nicknames and profiles are only for mates with all their picks in (the generate-profile function repeats this) */
export const PICKS_FOR_AI_PROFILE = 10;

export const hasFullTopTen = (member: Pick<FamilyMember, 'votes'>): boolean =>
  member.votes.length >= PICKS_FOR_AI_PROFILE;
