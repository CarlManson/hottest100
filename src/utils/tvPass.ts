// Lets a Chromecast show a hidden party. The TV isn't logged in, so the phone that casts makes a short-lived
// pass (make_tv_pass in supabase-add-tv-passes.sql) and sends it over with the party. public/cast-receiver.html
// keeps it on its window, and TV mode, in an iframe there, sends it with every database read.

type ReceiverWindow = Window & { fairestTvPass?: string | null };

/** The pass this TV was given, or null anywhere else. Read each time, as casting again brings a new one. */
export function readTvPass(): string | null {
  try {
    if (window.parent === window) return null;
    return (window.parent as ReceiverWindow).fairestTvPass || null;
  } catch {
    // Inside another site's frame: not our receiver
    return null;
  }
}

/** fetch for the Supabase client: adds the TV's pass to database reads */
export const fetchWithTvPass: typeof fetch = (input, init) => {
  const pass = readTvPass();
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!pass || !url.includes('/rest/v1/')) return fetch(input, init);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.set('x-tv-pass', pass);
  return fetch(input, { ...init, headers });
};
