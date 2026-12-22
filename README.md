# Fairest 100

A real-time scorecard for the triple j Hottest 100. Everyone picks their top 10 songs and tips the #1, then the leaderboard moves live as the countdown plays out, on phones, laptops and the TV.

Live at [fairest100.au](https://fairest100.au). Built with React 18, TypeScript, Tailwind CSS v4 + SCSS and Supabase.

---

## For players

Got a join link from a mate? See the **[Player guide](FAMILY_GUIDE.md)**. In short:

1. Open the join link, pick a username and password (no email needed)
2. Add yourself, pick your 10 songs and tip the song you reckon finishes #1
3. Add your mates if they're not playing on their own phones, and put everyone in a party
4. On countdown day, watch Home or TV mode as the songs come in

Picks lock when the countdown starts.

---

## Features

- **Mates & Picks**: a guided flow. Add yourself and your mates, search the songs (with album art and 30-second previews), build a top 10 and tip the winner. Can't find a song? Add it, with a check for lookalikes so nobody adds the same song twice
- **Player logins**: each person can have their own username and password, made from a join link. Players change only their own mates and picks, and everyone can see everyone's picks
- **Song Explorer**: anyone, logged in or not, can save as many songs as they like, listen through clips back to back, rank them by dragging or two at a time in Face-off, cut them down and send the top ten to their votes. Each list is private to its login; without one it stays in the browser, and moves to the account at the next login
- **Parties**: split mates into groups (family, work, the netball team). Home, the leaderboard and TV mode can show one party at a time, and each party has its own link. Parties can be closed so only their maker and the Admin/Host can add people
- **Pick the winner**: each mate tips one song to finish #1 for a +50 bonus
- **Home**: before the countdown, a big timer over a wall of album covers. During it, the song that just played, the podium, the climb to #1, the leaderboard, latest songs, tips and crowd favourites
- **TV mode**: a full-screen leaderboard for the telly that heats up as the countdown nears #1, with Cast, full screen and a "Show on your TV" guide. Old smart TVs can open `fairest100.au/tv` for a lightweight version
- **Avatars**: a photo (with crop and zoom) or a cartoon for each mate, or a coloured bubble with their initials
- **Installable app and song alerts**: add it to your home screen; on phones, opt-in alerts every 10 songs and when your picks come in, even with the app closed
- **AI nicknames and profiles**: optional, cheeky Aussie write-ups of each mate's taste, powered by Claude
- **Countdown entry**: Admin or Host enters results by hand, or switches on triple j auto-fill, which matches songs from triple j's countdown page every minute
- **Archive**: past years' leaderboards and results, saved by Archive & Reset
- **Share**: draw a mate's top 10 as a picture and share it

---

## Scoring

| Where the song lands | Points |
|---|---|
| Hottest 100 #100 | 101 |
| Hottest 100 #50 | 151 |
| Hottest 100 #1 | 200 |
| Hottest 200 #200 | 1 |
| Hottest 200 #101 | 100 |
| Tipped the #1 | +50 |

You only score for songs that make the countdown; the order of your top 10 is just for you. The Hottest 200 opens once all 100 Hottest 100 spots are filled.

---

## Logins & roles

Logins are Supabase Auth users. Sign-ups are off: Admin and Host are made by hand in the Supabase dashboard, and players make their own through a join link.

| Role | Can do |
|------|--------|
| **Visitor** (not logged in) | Home and TV mode (live once the countdown starts), song alerts, install the app |
| **Player** (one per person, from a join link) | Add up to 10 mates besides themselves, change their picks and winner tip until the countdown starts, make parties and join open ones, add a missing song, AI write-ups for their own mates, change their password |
| **Host** (one shared login) | Every mate, pick and party, countdown results, leaderboard, archive, and the countdown date in Settings → Event |
| **Admin** | Everything, including songs, join links, players, archives and all settings |

The login box takes a username: `host` becomes `host@fairest100.au` (`LOGIN_EMAIL_DOMAIN` in `src/context/AuthContext.tsx`). Player usernames become `name@players.fairest100.au` behind the scenes; nobody's email is asked for.

Row-level security in the database enforces all of this: everyone can read (except hidden parties and the mates only in them, which go just to people in the party, Admin and Host), only a signed-in role can write, and players can only write their own things. `supabase-unlock-writes.sql` is the emergency undo.

**Join links** (Settings → Players): make as many as you like, each with a name, a code and a party new players start in. Share `https://your-site/?join=CODE`. Changing a code stops the old link working; logins already made keep working. The Admin can also reset player passwords, delete logins and move mates between logins there.

---

## Set up your own

You'll need free accounts on GitHub and Supabase, and somewhere to host a static site (GitHub Pages, Netlify, Vercel, Cloudflare Pages).

### 1. Database

Create a Supabase project, then in the SQL Editor run these files from this repo, in this order:

1. `supabase-schema.sql` (tables)
2. `supabase-add-quip-column.sql`, `supabase-add-song-unique-index.sql`, `supabase-add-song-previews.sql`, `supabase-add-winner-pick.sql`, `supabase-add-push.sql`
3. Logins: in Authentication, turn off sign-ups and create an Admin (and optionally a Host) user, then run `supabase-add-roles.sql` (it has the steps at the top)
4. `supabase-lock-writes.sql` once both logins work
5. Players: `supabase-add-players.sql`, then `supabase-add-party-joining.sql`, `supabase-add-avatars.sql`, `supabase-add-cooldown-guard.sql`, `supabase-add-song-requests.sql`, `supabase-add-join-links.sql`, `supabase-add-join-link-labels.sql`, `supabase-harden-player-writes.sql`, `supabase-add-restricted-links.sql`, `supabase-limit-mate-names.sql`, `supabase-add-idle-player-cleanup.sql`, `supabase-limit-song-requests.sql`, `supabase-add-hidden-parties.sql`, `supabase-require-party.sql`, `supabase-add-explorer.sql`, `supabase-add-explorer-games.sql`
6. `supabase-lock-hottest-200.sql`

Every file is safe to run twice. Undo files: `supabase-unlock-writes.sql`, `supabase-remove-players.sql`, `supabase-remove-join-links.sql`, `supabase-remove-restricted-links.sql`, `supabase-remove-idle-player-cleanup.sql`, `supabase-remove-hidden-parties.sql`, `supabase-remove-require-party.sql`, `supabase-remove-explorer.sql`, `supabase-remove-explorer-games.sql`. If you run `supabase-add-idle-player-cleanup.sql` or `supabase-limit-song-requests.sql` again, run `supabase-add-explorer.sql` after it.

### 2. Edge functions

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy players --no-verify-jwt   # join links + player admin
supabase functions deploy send-push                 # alerts when the app is closed
supabase functions deploy triplej-countdown         # countdown auto-fill
# Optional AI write-ups
supabase secrets set ANTHROPIC_API_KEY=your_key
supabase functions deploy generate-profile
```

More in [supabase/functions/README.md](supabase/functions/README.md).

### 3. The site

```bash
npm install
cp .env.example .env   # add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev            # http://localhost:5173
```

Optional: `VITE_STREAM_URL` (Listen live button), `VITE_CAST_APP_ID` (Cast button). Event name, year, colours and artwork live in `src/config/brand.ts`.

Build with `npm run build` and host the `dist/` folder anywhere static. This repo deploys to GitHub Pages from `main` (see [DEPLOYMENT.md](DEPLOYMENT.md)). The build also writes the service worker (`/sw.js`) and the `/tv` page.

### 4. Each season

- Settings → Data → **Archive & Reset** once the Hottest 100 is done (saves the year, clears mates, picks, results and parties)
- Settings → Event: set the new countdown date
- Settings → Songs: import the new eligible songs (JSON with `artist`, `title`, `thumbnail`, `isAustralian`, `previewUrl`, or CSV `Artist, Title`)
- Update `SONGS_RELEASE_AT` in `src/utils/songsRelease.ts` and `countdownYear` in `src/config/brand.ts`, and rerun `scripts/build-art-wall.py` for the album-art wall

---

## Development

```bash
npm run dev      # dev server
npm run build    # type check + production build
npm run lint     # ESLint
npm test         # Vitest: scoring, awards, matching, alerts
```

[CLAUDE.md](CLAUDE.md) is the detailed map of the code. [CHANGELOG.md](CHANGELOG.md) lists every change.

---

## Data & privacy

- Everything lives in your own Supabase project (Postgres, with daily backups on the free plan)
- No emails for players, no analytics, no ads
- "Which mate are you?" for alerts is saved on that phone only
- Settings → Data exports everything as JSON

---

## Limits on the Supabase free plan

About 200 people can have the site open at once for live updates (realtime connections). Big reads are paged, so the 1,000-row API cap isn't a problem. If you expect a bigger crowd on countdown day, Supabase Pro for that month lifts the realtime limit.

---

## Thanks

- triple j, for the Hottest 100
- Supabase, for the free tier
- Everyone who argues about #1 every January
