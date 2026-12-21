/**
 * Longest name a mate can have, so it fits leaderboards, the podium and TV mode.
 * supabase-limit-mate-names.sql trims anything longer, and the players function
 * trims a new player's name too, so keep all three in step.
 */
export const MAX_MATE_NAME_LENGTH = 20;

/** A typed name, trimmed and cut to the limit */
export const cleanMateName = (name: string) => name.trim().slice(0, MAX_MATE_NAME_LENGTH).trim();
