/**
 * When this season's eligible songs are due to be added to the catalogue.
 * triple j publishes the list when voting opens (Tue 1 Dec 2026, 5:00 AM AWST), and the
 * import is scheduled for 8:00 AM AWST that morning. Update this each season.
 */
export const SONGS_RELEASE_AT = new Date('2026-12-01T08:00:00+08:00');

/** "1d 4h 12m", dropping leading zero units ("4h 12m", "12m"). Under a minute shows "<1m". */
export function formatTimeUntil(ms: number): string {
  const totalMinutes = Math.floor(ms / 60000);
  if (totalMinutes < 1) return '<1m';
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/**
 * triple j's own Hottest 100 voting. Mates & Picks shows an optional "vote there too" reminder
 * until voting closes (Fri 15 Jan 2027, 2:00 PM AWST). Update both each season.
 */
export const TRIPLEJ_VOTING_URL = 'https://hottest100.abc.net.au/';
export const TRIPLEJ_VOTING_CLOSES_AT = new Date('2027-01-15T14:00:00+08:00');
