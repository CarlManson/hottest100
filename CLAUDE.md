# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Triple J Hottest 100 Prediction Tracker - a web application for tracking predictions during the annual Triple J Hottest 100 countdown. Built with React, TypeScript, Tailwind CSS v4, and Supabase for real-time data synchronization.

## Development Commands

### Setup
```bash
npm install
```

### Development
```bash
npm run dev       # Start dev server at http://localhost:5173
npm run build     # TypeScript compile + production build
npm run preview   # Preview production build locally
npm run lint      # Run ESLint
npm test          # Run the Vitest tests
```

### Environment Setup
1. Copy `.env.example` to `.env`
2. Add Supabase credentials:
   - `VITE_SUPABASE_URL` - Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` - Supabase anonymous key
3. Run `supabase-schema.sql` in Supabase SQL Editor to create tables
4. Set up logins (see Logins & Roles below): create the users, run `supabase-add-roles.sql`, then `supabase-lock-writes.sql`

### Logins & Roles
- Real Supabase Auth logins (email + password, sign-ups off, users created by hand in the dashboard). The login box takes a username; a bare `host` becomes `host@fairest100.au` (`LOGIN_EMAIL_DOMAIN` in `src/context/AuthContext.tsx`), or a full email works too.
- Roles live in `user_roles` (`admin` | `host`); `app_role()` returns the signed-in user's role. `useAuth()` exposes `role`, `isAdmin`, `isSignedIn`.
- **Admin**: everything. **Host** (one shared login): Mates & Picks (add, edit, delete mates, picks, AI nicknames/profiles), Parties, Countdown results, Leaderboard, Archive viewing, and Settings with only the countdown date (Event, no tabs).
- Enforced by RLS (`supabase-lock-writes.sql`): everyone can read every table (Home, TV, /tv polling, realtime) except hidden parties and mates only in them; writes need a role. Songs, archives and other settings are Admin only; Host may write `app_settings` only for `countdown_date`. `supabase-unlock-writes.sql` is the emergency undo.
- The `generate-profile` edge function checks `app_role()` from the caller's token, so only a signed-in Admin/Host can spend API credit. `profileGenerator.ts` sends the session token via `authHeader()`.
- One menu for every screen size: `menuItems` in `App.tsx` is the single list of labels and visibility rules, rendered once as `.site-menu` (a dropdown column below 1024px / `lg`, a bar above it; `_menu.scss`). Change labels there, never per layout. The Admin's full bar is a tight fit up to 1280px (`_menu.scss` shrinks its padding), so measure it at 1024px and 1280px after adding an item.
- The menu button shows for everyone below 1024px: visitors get Home, Song Explorer (once available), TV Mode and Log in; Admin/Host also get their pages, Settings and Log out (also on the desktop nav bar). Desktop visitors have no menu, so the footer keeps a Log in link for them; the hero's Log in button stays.
- Countdown and Leaderboard are always in the Admin's menu. For the Host they stay hidden until the countdown starts (date reached or first result); `#countdown` / `#leaderboard` still open, Settings → Event links to them, and `PreCountdownNotice` explains.
- First load: `AppLoading` (also inlined in `index.html`'s `#root`) covers the page until `useFirstScreenReady` says the login is checked, AppContext's first load is done, the countdown date is fetched and the heading font is in (6s cap). It only applies once, never on later reloads.
- **Player** logins (one per person, `supabase-add-players.sql`): made on the Join screen (`JoinModal.tsx`) with the group's join code, by the `players` edge function. No emails: username `sam` is `sam@players.fairest100.au` (`PLAYER_EMAIL_DOMAIN` in `src/utils/auth.ts`, kept in step with the function). A join link is `/?join=CODE`. Players own the mates they add (`family_members.owner_id`; their own mate also has `user_id`), themselves plus at most 10 others (or fewer from a restricted link: `maxMates` from `useAuth()`, `guard_player_mates`), and can change those mates' picks and winner pick until the countdown starts (`countdown_started()` in the database). They can make parties with anyone's mates in them (`groups.owner_id`) and change only their own. They can also put their own mates into any party that isn't closed (`groups.closed`, `group_open()`), and take them out of any party (Join button in `PartyManager.tsx`, `setMateInGroup`, `supabase-add-party-joining.sql`). The Closed switch hides until the column exists (`groupsClosedAvailable`). No Settings or Countdown entry. `generate-profile` lets a player generate only for a mate they own.
- Join links (`supabase-add-join-links.sql`, table `join_codes`, service role only; `label` from `supabase-add-join-link-labels.sql`, UI in `JoinLinksSettings.tsx`): several codes, each with an optional name and party (`group_id`) that the new player's own mate goes into; `join` returns `groupId` and App selects that party. Before the SQL, the function falls back to the single `join_config` code. Admin actions `list-links` / `add-link` / `update-link` / `remove-link`.
- Everyone is always in at least one party (`supabase-require-party.sql`, undo `supabase-remove-require-party.sql`): mates are added with the `add_mate(name, party, is_me)` RPC (`addFamilyMember` with `groupId`), a deferred trigger refuses a new mate with no party, and triggers on `group_members` refuse leaving, or deleting, someone's only party (`partyErrorMessage` shows the database's message). They apply to every signed-in role, not the service role or SQL Editor, and hidden parties count. Never auto-place a mate in a party: the add form asks when it can't tell. Join links must have a party; one whose party was deleted refuses joins until the Admin picks another (`update-link` also gives it to its players with no `home_group_id`).
- Restricted links (`supabase-add-restricted-links.sql`): each link has `max_mates` (0-10 besides themselves), `max_joins` (null = no limit) and `party_locked`. `join` copies them onto the player in `player_access` (server only; `my_player_access()` RPC for the app, read in `AuthContext` as `maxMates` / `partyLocked` / `homePartyId`). `guard_player_mates` uses `player_max_mates()`; RESTRICTIVE policies stop a locked player joining any party but their home one, leaving it, or making/changing parties (Admin/Host unaffected). `update-link` pushes mates/lock changes to players who joined with the code; a code rename passes `fromCode` so they follow it. Mates & Picks hides the add box (0 mates), the "Add to" choice and `PartyManager` for locked players. Undo: `supabase-remove-restricted-links.sql`.
- Idle clean-up (`supabase-add-idle-player-cleanup.sql`): a pg_cron job (`remove-idle-players`, every 15 min) deletes the login and mates of players from links with `max_mates` under 10 with fewer than 2 picks across their mates (a winner tip doesn't count) 6 hours after joining, last changing a pick (`player_access.last_pick_at`, set by triggers on `votes` inserts and deletes, since saving picks deletes and re-adds them) or last adding a mate. Off once the countdown starts or while there are no songs; logins with no mates go too, unless they joined before the last Archive & Reset. `my_player_access()` returns the deadline (`picksDueAt` from `useAuth()`; non-null turns on the warning on Mates & Picks). Undo: `supabase-remove-idle-player-cleanup.sql`.
- Admin manages players in Settings → Players (`PlayersSettings.tsx`): add join links (code + party), copy them, or edit one (pencil: new code = add-link + remove-link, party = update-link, or remove) ("Manage parties" opens the Parties page), reset passwords (temporary password shown once), delete logins, move mates between logins. Players change their own password on Mates & Picks (`MyLoginCard.tsx`). `supabase-remove-players.sql` undoes the player rules. Deploy the function with `supabase functions deploy players --no-verify-jwt`.
- Supabase keeps the session in localStorage and refreshes it. The old `hottest100_auth` flag and cookie are cleared on load.

## Architecture

### State Management & Data Flow
- **Global State**: Managed via React Context (`src/context/AppContext.tsx`)
- **Data Source**: Supabase PostgreSQL database with real-time subscriptions
- **State Pattern**: Context Provider wraps entire app, exposing state + mutation methods
- **Real-time Sync**: Supabase real-time channels subscribe to all table changes, automatically updating local state

### Database Schema
Main tables (see `supabase-schema.sql` and the `supabase-add-*.sql` files; the README lists the order to run them in):
- `songs` - Eligible songs with metadata (title, artist, thumbnail, is_australian, preview_url)
- `family_members` - Users who can vote (database table name kept as-is for compatibility)
- `votes` - Top 10 picks per member (1-10 ranking)
- `countdown_results` - Actual Hottest 100/200 results (type: 'hottest100' or 'hottest200')
- `member_profiles` - AI-generated profiles (label, music_taste_description, timestamps)
- `archives` - Historical year data (year, archived_at, data as JSONB)
- `app_settings` - Shared key/value settings (e.g. `countdown_date`, `app_icon`)
- `groups` / `group_members` - Optional member groups for filtered leaderboards (see `supabase-add-groups.sql`). Groups belong to the current season: Archive & Reset saves them into the archive and clears them with the members.

All tables use UUIDs as primary keys with foreign key constraints and ON DELETE CASCADE.

### Component Structure
Single-page app with tab navigation:
- `App.tsx` - Root component with tab navigation
- `PublicHome.tsx` - Home page (public and logged-in landing page) with podium quips and live leaderboard
- `Settings.tsx` - Tabbed interface (Event, Players, Style, AI Prompts, Songs, Data); Host sees Event only, with no tabs
- `VotingInterface.tsx` - Add members, select member, rank their top 10
- `CountdownEntry.tsx` - Enter actual countdown results (separate tabs for 100 vs 200)
- `Leaderboard.tsx` - Final rankings with scoring breakdown
- `Archive.tsx` - View historical years (only visible when archives exist)
- `PrivacyModal.tsx` - Privacy policy popup, opened from the footer (no login needed). Update it whenever the site stores something new about people or sends it to another service
- Every screen except Home is lazy-loaded (`lazyScreen` in `src/utils/lazyScreen.ts`); archives load only their years up front, and `loadArchiveData(id)` fetches a year when the Archive page opens

### Scoring System
Implemented in `src/utils/scoring.ts`:
- **Hottest 100, before any Hottest 200 result**: Position 100 = 1 point, Position 1 = 100 points
  - Formula: `1 + (100 - position)`
- **Hottest 100, once the first Hottest 200 result is in**: every pick goes up by 100 (Position 100 = 101 points, Position 1 = 200 points)
  - Formula: `101 + (100 - position)`
- **Hottest 200**: Position 200 = 1 point, Position 101 = 100 points
  - Formula: `201 - position`
- Only songs that appear in countdown earn points (vote ranking doesn't affect points)
- **Winner pick bonus**: each member can tip one catalogue song to finish #1 (`family_members.winner_song_id`, see `supabase-add-winner-pick.sql`). `calculateScore` adds `WINNER_PICK_BONUSES` by where it lands (50 for #1, 20 for #2, 10 for #3, as soon as that song is entered), with or without the Hottest 200, and whether or not the song is in their top 10. Copy uses `WINNER_PICK_RULE`; `tv/index.html` and `supabase/functions/_shared/pushPlan.ts` repeat the tiers, so change all three together. The 20/10 is a surprise "consolation prize": copy before the countdown only mentions +50 for #1, and `CONSOLATION_RULE` shows only once `consolationRevealed()` (#3 is in). A tip at #2/#3 has status `placed`; `tipCallout` writes the line under the current song on Home and TV. Picks lock with the votes when the countdown timer ends (or the first result is entered). Status helpers live in `src/utils/winnerPick.ts`; features hide themselves until the column exists (`winnerPickAvailable`).

### Type Definitions
Core types in `src/types.ts`:
- `Song` - id, title, artist, thumbnail?, isAustralian?, previewUrl?
- `FamilyMember` - id, name, votes[], winnerSongId?, ownerId?, userId?, avatarPath?
- `Vote` - songId, rank (1-10)
- `CountdownResult` - songId, position (1-100 or 101-200), quip?
- `Group` - id, name, emoji?, memberIds[], ownerId?, closed?, hidden?
- `AppState` - songs[], familyMembers[], countdownResults[], hottest200Results[], profiles[]

### Data Layer Pattern
`AppContext.tsx` handles all database operations:
1. Initial load on mount (`loadAllData`)
2. Real-time subscriptions to all tables
3. Mutation methods (add/update/remove) that write to Supabase
4. Subscriptions trigger reloads, updating local state
5. Components consume via `useApp()` hook

Data mapping: Snake_case in DB (PostgreSQL) → camelCase in app (JavaScript/TypeScript)

**1,000-row cap:** the Supabase API returns at most 1,000 rows per request. Any table that can grow past that (songs, votes, members, profiles, group members, push subscriptions, user roles) is read with `fetchAllRows` (`supabase/functions/_shared/fetchAllRows.ts`, re-exported from `src/utils/fetchAllRows.ts`), which pages with `.range()`; give each query a full order ending in a unique column. `tv/index.html` pages the same way with `limit`/`offset` (`getAll`).

### Styling
- Tailwind CSS v4 with PostCSS
- Underwater theme: colours, artwork and the event name come from `src/config/brand.ts` (`--brand-*`, `bg-primary-500` and friends in `src/index.css`), so don't hard-code brand colours. More in `CSS_DOCUMENTATION.md`
- Responsive design with sticky navigation
- Heading font: Protest Strike (`$display-font` in `_variables.scss`, `@font-face` in `_fonts.scss`), served from `src/assets/fonts/`. One weight, sized up with `size-adjust`. `scripts/build-heading-font.py` adds equal-width digits, so use `tabular-nums` only on numbers that tick; leave it off big static numbers, where it makes gaps around a 1. `tv/index.html` keeps Helvetica
- Album artwork thumbnails displayed via Song.thumbnail URLs

**CSS Class Naming Conventions:**
All major components use descriptive class names alongside Tailwind utilities for easier custom styling:
- **Structural classes**: Component containers (e.g., `hero-banner`, `leaderboard-section`, `awards-grid`)
- **Element classes**: Individual elements within components (e.g., `song-title`, `member-name`, `rank-badge`)
- **Modifier pattern**: Related elements grouped by prefix (e.g., `profile-pick-*`, `award-*`, `leaderboard-*`)

Example hierarchy:
```html
<div class="leaderboard-entry">
  <div class="rank-badge">...</div>
  <div class="member-info">
    <div class="member-name-row">
      <div class="member-name">...</div>
      <span class="member-label">...</span>
    </div>
    <div class="member-stats">...</div>
  </div>
  <div class="member-score">...</div>
</div>
```

See `PublicHome.tsx` for complete class reference. Custom SCSS can target these classes in `src/styles/` directory. Vite compiles `src/styles/index.scss` directly (no checked-in CSS).

## Key Implementation Details

### Settings Page
`Settings.tsx` provides a tabbed interface for all administrative functions. **Event** (countdown date, links to Countdown/Leaderboard), **Players** (join links, logins; Admin), **Style** (app icon; Admin), plus:

**Songs Tab** - Import and manage songs:
- JSON import: `[{"artist": "...", "title": "...", "thumbnail": "url", "isAustralian": true}]`
- CSV import: One per line `Artist Name, Song Title`
- Manual entry: Form with fields for artist (with autocomplete), title, thumbnail URL (optional), and Australian artist checkbox
- Artist autocomplete suggests existing artists from song list
- View/remove current songs

**AI Prompts Tab** - Configure AI profile generation:
- Shows the nickname and music taste prompts, saved in the browser for reference only. Changing what the AI is asked means editing and redeploying `generate-profile`
- Reset rate limits

**Data Tab** - Export and manage all data:
- View statistics (songs, members, results counts)
- Export songs, mates (with picks and tips) and results as JSON; no parties, AI profiles or logins. The free plan has no automatic backups
- Export the countdown as a playlist (copy, or CSV)
- Archive & Reset: Available once the Hottest 100 is complete (100 results); the Hottest 200 is archived as it stands
  - Configurable year input
  - Archives all data (songs, members, votes, results, profiles, parties) to database
  - Clears all current data for fresh start
  - Two-click confirmation with warning
- Clear all data (with confirmation)

### Voting Flow
1. Pick a mate under Who's playing (or add one)
2. Search/filter the song list (sort by artist, song or most picked)
3. Add up to 10 songs with the + button (enforced); rank is the order they were added, and removing one closes the gap
4. Tip a winner with the crown
5. Each change saves straight away via `updateFamilyMember()`

### Before the Countdown (Home + Mates & Picks)
- Until the countdown starts (and no results), Home's hero is always the dark timer feature (`hero-banner--feature`), songs or not, with the countdown date under it.
- Visitors see only the timer and a Log in button ("Log in to add you and your mates"); that login lands on Mates & Picks (`loginNext` in `App.tsx`), or on Home when a mate they added already has a pick (`hasOwnPicks`), and the login box asks them to get the group's login.
- Signed-in Admin/Host (once songs exist) get an "Add you and your mates" button, then `PreCountdownGuide.tsx` (How it works + Who's in with each mate's progress). Styles in `src/styles/_picks.scss`.
- Mates & Picks (`VotingInterface.tsx`) is a guided flow: intro + three-step tracker, "Who's playing?" (a new mate opens straight into picking), "Picks for X" as one card (`.picks-board`): progress, a short tip, then the song finder and the dark Top 10 side by side on desktop; below 1024px a tab switch (`pickView`, `.picks-tabs`) shows one at a time, with a "N to go" row instead of empty slots. It flips to the picks when the 10th song goes in, where the "all set" box points at the next mate. There's no separate "Everyone's Picks" list: players get an "Everyone else" list under their own mates (`otherMates`, view only), and someone else's mate opens the board as `is-view-only` (picks only). With 10 picks and no winner tipped (`waitingOnWinner`), the board turns gold (`.picks-board.is-tip-winner`, `.picks-winner-prompt`) and stays on the songs until a crown is tapped or skipped, then shows the finished list. New mates go into the party in "Add to" (`addParty`, defaults to the Who's playing party, joinable ones only). Who's playing has a party dropdown (`mateParty`, shown once parties exist; it starts on Home's party from `useGroupView()` until changed here, without changing Home's) over a height-capped scrolling list (`.picks-mates-scroll.is-capped`).
- TV mode before the countdown: over 8 mates (`is-crowd` in `TVMode.tsx`), names go in 3 to 5 full-width columns whose rows shrink to fit (`--tv-mate-row`), so the timer keeps its size. Avatar initials are HTML, not SVG text, which Carl's TV drew off-centre in a scaled list
- **Countdown-day pre-show** (Carl's ask, 27 Dec 2026): for the last 12 hours TV mode shows `TvPreShow.tsx` slides under a smaller timer. What's on them is worked out in `src/utils/preShow.ts` from `visibleMembers` only. Carl's rule is "have standards": a mate gets a card only with a real story (`mateStories`), and every slide has a bar to clear (the constants at the top); never add filler. With no slides the usual names list stays. Last call joins in for the last 2 hours. The last 10 minutes drive `--current-song` for the heat colours, then `.tv-final`. `?preshow=<minutes>` previews it (Cast passes it on). Slides use the small covers in `public/covers/`, written by `scripts/build-art-wall.py` (`--covers-only` for just those); rerun it each season
- TV mode keeps its pre-countdown timer once songs are loaded (the old "hide when songs exist" CSS is gone from Home and TV).

### Home redesign (TV mode style)
- Before the countdown, `ArtWall.tsx` draws a tilted, drifting wall of every cover behind the timer (`hero-banner--art`). Covers are packed into strips by `scripts/build-art-wall.py` (writes `public/art-wall/row-<n>.webp` + `src/data/artWall.json`); rerun it each season after the song list is in. Phones reuse the first 4 strips. The timer is TV-style big type (`_home.scss`)
- Once results exist, `HomeStage.tsx` replaces the hero: TV mode's `TvNowArt`/`TvNowPlaying`/`TvStandings` (podium only, `showField={false}`; steps come from `podiumSteps` in `src/utils/podium.ts`: the top three mates, each with their shared rank, so ties never leave a step empty, and `tv/index.html` repeats it)/`TvClimb` plus "the countdown in numbers" (`home-stats`). Base styles for those pieces are shared from `_tv.scss` (the `[data-display-mode=tv], .home-stage` block); TV's one-screen sizing stays TV-only. Below it, `home-live-grid`: leaderboard beside latest songs, Tipped to Win and Crowd Favourites (`MostPickedSongs` with `positions`; only songs with 2+ pickers, `MIN_CROWD_PICKS`, hidden when none)
- See-through header on Home: when Home opens dark (timer or stage), `.app-shell.is-home:has(...)` in `_home.scss` lays the header and menu bar over the page. App.tsx measures `--home-header-h` / `--home-top` and sets `.is-scrolled`, when the menu bar goes solid and fixed. The install bar renders under the hero (`belowHero`)

### Share picture (Facebook link previews)
- The `og:` tags in `index.html` point at `public/share/fairest-100-2026.jpg` (the logo over the cover wall, Carl's choice, 28 Dec 2026), made by `scripts/build-share-image.py`. Rerun it each season under a new file name, as Facebook keeps old pictures, and check the covers up close: some have nudity
- Never add `og:url`: Facebook would swap join links for it and lose the code

### Song List Countdown
- `SongsReleaseCountdown.tsx` shows signed-in Admin/Host a text line, "Songs added in 1d 4h 12m", under the Home countdown timer and at the top of Mates & Picks. It hides once songs exist or the time passes.
- The time is `SONGS_RELEASE_AT` in `src/utils/songsRelease.ts` (1 Dec 2026, 8:00 AM AWST). Update it each season.
- Mates & Picks also shows an optional "vote on triple j's site too" note with a link (`TRIPLEJ_VOTING_URL`) until `TRIPLEJ_VOTING_CLOSES_AT` (15 Jan 2027, 2:00 PM AWST), both in the same file. Update them each season.

### Adding a missing song
- Mates & Picks has "Can't find a song? Add it" (`AddSongModal.tsx`) for anyone signed in (players until the countdown starts, and never players from restricted links: `restrictedLogin`, trigger `guard_song_requests` in `supabase-limit-song-requests.sql`, which also stops other players at 5 songs each). Added songs nobody has picked or tipped for a day are removed hourly by pg_cron (`remove-unused-added-songs`, server-only table `added_songs`, same file; not songs from Settings, and not once the countdown starts). It calls the `add_song` database function (`supabase-add-song-requests.sql`, `requestSong` in AppContext), which adds one song or hands back the existing one; bulk import stays Admin only (songs RLS unchanged).
- Lookalikes show while typing (`findSongLookalikes` in `src/utils/songDuplicates.ts`, built on the triple j matcher's `normalise`/`titleScore`/`artistScore`); an exact match blocks the add. A new song goes straight into the selected mate's top 10 if there's room.

### Explorer
- `#explorer` (`Explorer.tsx`, `ExplorerRanking.tsx`, `ExplorerPaste.tsx`, `ExplorerVotes.tsx`, `ExplorerSheet.tsx`, `_explorer.scss`): save any number of songs, rank them, cut to ten, send the ten to a mate's votes. Anyone can use it; on the site it's "Song Explorer" (code and `#explorer` keep the short name) and "My list", never "shortlist" (that's triple j's word). Hidden until `supabase-add-explorer.sql` has run (`useExplorerAvailable`); undo `supabase-remove-explorer.sql`
- **Visitors** (Carl's call, 22 Dec 2026): with no `userId`, `useExplorerList` and `useExplorerProgress` keep everything in localStorage (`src/utils/explorerGuest.ts`), with Copy my list as the main button. `useGuestCarry` (App) moves it to the account at login (`joinLists`: the account's order first, new songs at the bottom), clearing each part from the browser once saved; Explorer waits for it. While the timer runs, Home has its own **Song Explorer** section under the hero for visitors only, with just a small link beside How it works when logged in (`HomeExplorer.tsx`; covers from `FACE_OFFS` in `scripts/build-art-wall.py`), and `VotingClosesCountdown` under the date until `TRIPLEJ_VOTING_CLOSES_AT`
- My list panel: small Copy and Undo at the top, the "Can't decide? Face-off" banner, the ten, Make these my votes right under number 10 (`underTen`), the rest, then Copy my list. Carl dropped Cull round on 22 Dec 2026, so don't bring it back
- `explorer_lists` holds one row per login (ordered `song_ids`, `cut_ids`, `version`), readable only by its owner. Writes go through `save_explorer_list(songs, cut, version)`, which hands back the newer copy instead of overwriting when another device saved first, and refuses once the countdown starts. `useExplorerList.ts` saves 0.5s after a change, one save at a time, and keeps the undo history
- `set_mate_votes(member, songs)` swaps a mate's picks in one step under the caller's own RLS (`setMateVotes` in AppContext)
- Copying between My list and a mate's picks (Carl's ask, 24 Dec 2026; logged in only, off once the countdown starts): `ExplorerVotes.tsx` sends (replace, or add with tick boxes capped at ten, `mergeChoices`), `ExplorerBringIn.tsx` brings picks in (bottom, top or replace, `bringIn`). Both name the mate through `ExplorerMate.tsx`, with a dropdown when the login has several. Mates & Picks opens either popup for one mate through App's `explorerJob`
- List edits are pure functions in `src/utils/explorerList.ts`; `cutSongs` (shown as "reject") moves songs to the cut pile but never ones in the list: Carl's rule (24 Dec 2026) is that a song has to be taken out of My list before it can be rejected. The cross in My list and unticking under All songs both just remove
- The SQL also replaces `player_picks_due` (a limited-link player with 10+ saved songs has 48 hours from their last list change, 6 with fewer) and `remove_unused_added_songs` (songs in a list count as in use), so run it again after re-running the files that first made those
- **Listen through** (`ExplorerListen.tsx`) and **Face-off** (`ExplorerFaceOff.tsx`) share the full-screen `ExplorerStage.tsx`. They need `supabase-add-explorer-games.sql` (tables `explorer_heard`, `explorer_duels`, own rows only, locked with the countdown; undo `supabase-remove-explorer-games.sql`) and hide until it has run (`useExplorerProgress().available`). `useExplorerProgress.ts` queues writes and resends them after a dropped connection, so every write must be safe to repeat
- Its own look lives in `_explorer-look.scss` (colours and type; layout stays in `_explorer.scss`), scoped to `.app-shell.is-explorer`, set in App.tsx: Face-off's plum/teal split, yellow poster type and buttons, pink for All songs, blue for My list. Popups stay white
- Listen through (Carl's design, 23 Dec 2026): swipe left = reject, swipe right = back/undo (`useSwipeAway.ts`), tap the cover = add, Skip for now = goes to the back of the same queue, so it ends only when every song is added or rejected (autoplay stops after a whole round with no answers). Rejected songs are the list's `cut` pile (so no extra table), marked in All songs, where a switch hides them (`HIDE_REJECTED_KEY`, per device). Every answer marks the song heard; Listen through plays in random order by default (Carl's call): unheard songs first, then heard ones that are neither saved nor rejected
- All songs rows swipe either way to reject, or to bring a rejected one back (`useSwipeRows.ts`, one set of handlers on the list; `data-swiping` on the row drives the CSS). `swiped` in `Explorer.tsx` is the message with its own Undo; swiping a song in the list (`data-swipe-stuck`) only says to take it out first. Sorted by artist (the default), left takes every song with exactly that artist name (`artistSwipe`: filters don't matter, never songs in the list) and right takes one
- All songs shows only Listen through, search and a **Filter** button (Carl found the old rows too busy, 24 Dec 2026): sort, filters, Hide rejected and Reset live in its sheet (`filtering`), filters that are on show as chips (`.explorer-on`, but not Hide rejected: Carl's call), and the swipe tip goes after the first swipe on a device (`SWIPED_KEY`). Put new options in the sheet, not above the list
- `ExplorerToTop.tsx` is the floating Top button, last in both panels. On desktop All songs scrolls inside its panel, so it watches that scroll too
- Reset (in the Filter sheet) empties My list and the cut pile after a warning, with its own Undo (`wiped`). It leaves votes, heard clips and Face-off results alone
- `ExplorerHowTo.tsx` covers Listen through the first time on each device (`HOW_TO_KEY`) and from the info button; clips wait until it's closed
- Phones take a swipe from the screen edge as Back and a page can't stop that, so `ExplorerStage` runs `useBackGuard.ts`: spare history entries (topped up on each tap, removed on close) soak up the back, and in Listen through the edge it started from decides reject or undo (`onEdgeSwipe`). Any other back needs a second one to close. The dialog is `closedby="none"` so Chrome sends back to history, so Escape is handled by hand
- Face-off never ends and never removes a song by itself. Rules are in `src/utils/faceOff.ts`: `nextPair` gives every song two games, then favours the least played and the ones near the line, but a song under about half the average number of games goes next (`CATCH_UP`, Carl's OK 25 Dec 2026); the order is a Bradley-Terry fit where every song starts level (Carl's call, 25 Dec 2026: where a song started must have no say), and songs with no results keep their place; `picksNeeded` (two per song) is the Encore level, where the order is worth trusting. Those numbers and `HOLD` were tuned by simulation. The list reorders only when they stop or open My order (a localStorage flag, `WAITING_KEY`, catches a page closed mid-run). Results with `counts` false (song moved by hand) only help avoid repeat pairings. A song's rank shows only after the pick, so it can't sway anyone
- **Losing runs** (Carl's ask, 28 Dec 2026): `losingRun` offers to take a song out of My list (never reject it) at every third loss in a row, only below the ten, with more than ten songs, and never a locked one. The question waits for the result to play out and holds the next pair, so the pair on screen never changes under anyone. Results against songs that have left still count (`countingDuels`, `weights`), or taking one out would set progress back; in simulations that found the real ten as often with 5 to 7 fewer picks
- **Rules** (Carl's ask, 28 Dec 2026; optional, all off by default): `src/utils/faceOffRules.ts`, popup `ExplorerRules.tsx`, saved per device (`hottest100_faceoff_rules`). Songs per artist, Aussie songs, no Like A Versions. Rules never change a pick's worth: `rankByDuels` ranks, then `ruleBook().arrange` chooses the ten, so pass the book wherever My list's order is worked out. During play nothing favours one of an artist's songs over another (Carl's call): places after a pick are on results alone, and a close race for the artist's spot brings both songs back more often. Locked songs count towards the rules but never move; a list too short still fills the ten (`met`). `distance` points `nextPair` at the calls that decide the ten under the rules (in simulations that found more of the real ten for the same picks)
- Face-off's Reset (Carl's ask, 25 Dec 2026; in the game and on My order) forgets every pick after a warning, with no undo; it leaves My list's order and locks alone
- Face-off's covers stack corner to corner on phones at least 700px tall (Carl's ask, 25 Dec 2026), sized by the height left (subgrid in `_explorer.scss`); anything shorter or wider keeps them side by side, where they come out bigger
- **Phone held sideways** (Carl's ask, 28 Dec 2026): one block at `(orientation: landscape) and (max-height: 500px)` in `_explorer.scss` puts Listen through, How it works, Face-off and My order on one screen, CSS only, so turning the phone never loses the place. In Listen through the swipe area is a subgrid under the whole screen; the buttons sit above it. Face-off drops its tip line there
- **Locks** (Carl's ask, 25 Dec 2026): in My list, swipe left = take out, swipe right = lock at its number or unlock (`useSwipeRows` with `data-swipe-stays`). `ExplorerList.locked` / `explorer_lists.locked_ids` (`supabase-add-explorer-locks.sql`; until it has run, locks are hidden for logins via `canLock`). `holdLocks(before, after)` puts locked songs back at their number after any edit, and Explorer's `change` runs it every time, so never call the hook's `change` directly. Locked songs sit out Face-off
- **Controls suit the device** (Carl's ask, 25 Dec 2026): a button that only repeats a swipe gets `is-swipe-instead`, which hides it on touch screens (still there for screen readers and keyboards) and keeps it for a mouse. Wording swaps with `is-touch` / `is-keys`. Every swipe needs a button or key that does the same
- Drag uses dnd-kit with its own strategy (`sorting` in `ExplorerRanking.tsx`, so locked rows don't shift), which needs every row the same height so the line under #10 stays still
- Paste matching is `src/utils/pasteSongs.ts`. Spotify links go through `src/data/spotifyTracks.json` (track id to preview-clip id), made by `scripts/build-song-links.py` from triple j's voting page; rerun it each season

### Song Previews
- `songs.preview_url` (`supabase-add-song-previews.sql`) holds triple j's ~30s sample for each song. `SongArtwork.tsx` draws the album art with a play/pause button over it when a song has one; it's used on Mates & Picks (catalogue, top 10, winner pick), profile picks and Most Picked. Tapping it never selects the row.
- `src/utils/previewPlayer.ts` keeps one shared `<audio>`, so starting a clip stops the last one. A clip starts over when you come back to it, except between a Face-off pair (`keepPlaces`).
- **Spotify links** (Carl's ask, 28 Dec 2026, "that doesn't get in the way", and without having to play the clip first): in lists (All songs, Mates & Picks, a mate's top 10, Crowd Favourites) tapping a song's name opens its row with the link and the whole title (`SongRowText.tsx`, one open at a time; tapping never adds a song). My list opens its popup instead, because dragging needs every row the same height. Listen through has it in the cover's top right corner. Face-off's order and the song playing now on Home show `SongLink` beside or under the artist. Links come only from triple j's list (`spotifyTracks.json`); Carl's call is not to look for the ones it doesn't have. TV mode has no links
- **Save to Liked Songs** (Carl's ask, 28 Dec 2026: save on the spot if logged in to Spotify, otherwise the links as they are): `SongSpotify.tsx` adds Spotify's own 80px player to open rows and My list's popup. A site can't tell who's logged in to Spotify, so it shows for everyone as soon as a row opens (Carl expected it there, not behind a button) until they tap Hide player, remembered on the device (`src/utils/spotifyPlayer.ts`). The link button shows only when the player doesn't (Carl's call). It's also in Face-off's losing-run question, so a song can be saved before it's taken out (Carl's ask). Hidden in Safari/iOS and Firefox, which keep logins out of embedded players (`canSaveInPlayer`). Never crop or cover the player
- Catalogue source: triple j's voting site (hottest100.abc.net.au/browse/artist/a holds every track as JSON: `title`, `artist_name`, `thumbnail`, `preview`, `aus`). Art lives at `https://www.abc.net.au/triplej/albums/<thumbnail>`, clips at `https://abcmedia.akamaized.net/triplej/hottest100/<yy>/samples/<preview>` (the page's `samples.preview_location`).

### Countdown Entry
Two separate lists (Hottest 100 vs 200) stored in same table, differentiated by `type` column. Position number determines which list automatically.

**Hottest 200 lock:** the Hottest 200 stays completely locked until all 100 Hottest 100 spots are filled (`src/utils/hottest200Lock.ts`). `loadCountdownResults` hands the app an empty `hottest200Results` until then, so every screen, score and alert ignores it; the Countdown page's 200 tab is locked, auto-fill and the add/update methods refuse it, `tv/index.html` repeats the rule, and `supabase-lock-hottest-200.sql` (trigger `guard_hottest200_lock`) makes the database refuse it.

Countdown and Leaderboard are only for logged-in users. The Admin always sees them in the menu; the Host only once the countdown is underway (`useCountdownDateReached()` or any result entered). Before then `PreCountdownNotice` says it's a test run (Admin) or why it's not in the menu (Host).

### triple j Auto-fill
- `TriplejAutoFill.tsx` sits on the Countdown page. Its switch (remembered per browser) checks triple j every 60s and adds the songs it can match to the active tab's countdown. "Check now" is a dry run.
- The browser can't fetch abc.net.au (no CORS), so the `triplej-countdown` edge function (Admin/Host only, no secrets) reads the main page `/triplej/countdown/hottest100` first (songs are expected there as they play), then `/<yy>/1-100` (or `101-200`), then `/<yy>`, and returns `songsPrepared` from the page's `__NEXT_DATA__` SongCountdown component, or failing that any list of `{position, title, artist}` in the page data. The main page is only trusted when its title/canonical is the requested year. Deploy with `supabase functions deploy triplej-countdown`.
- Matching is non-AI (`src/utils/triplejMatch.ts`): normalised titles/artists, letter-pair similarity, title weighted 0.7. Unmatched songs, close calls, songs already in the other countdown, and positions already holding a different song are listed for a person, never overwritten. Adds are single inserts, so two browsers can't duplicate (unique position/song per type).
- `?triplejYear=25` tests against an older countdown. The year defaults to triple j's (the Hottest 100 of 2026 airs in Jan 2027 at `/26`).

### Real-time Updates
Supabase channels (`*-channel`) subscribe to all operations (`event: '*'`) on respective tables. On any change, relevant load function re-fetches data, triggering React re-renders across all connected clients.

**Countdown Update Protection:**
During countdown updates (DELETE→INSERT operations), the app prevents the temporary 0-results state from appearing:
- `isUpdatingCountdown` and `isUpdatingHottest200` ref flags block real-time subscription updates
- Users maintain their current view during the DELETE→INSERT gap
- After operation completes, manual reload syncs all users
- Loading overlay prevents interaction during updates
- Multi-user safe: all clients see consistent state, never flicker to 0 results

### AI Member Profiles (Optional Feature)
The app includes an optional AI feature powered by Claude (Anthropic API) that generates personality profiles for members with cheeky Aussie personality.

**Implementation:**
- **Supabase Edge Function**: `supabase/functions/generate-profile/index.ts`
- **Model**: Claude Haiku 5.5 (`claude-haiku-5-5`, fast, cost-effective). Claude 3 Haiku was retired on 20 Apr 2026, which broke generation until 1 Dec 2026
- **API Key Storage**: Stored as Supabase secret, NOT in client .env file
- **Tone**: Cheeky Aussie music critic - funny, playful, uses natural Aussie slang

**Two Generation Types:**
1. **Nickname Generation** (`generateLabel`)
   - Generates creative 2-3 word label only
   - Examples: "Chart Chaser", "Bandcamp Browser", "Pub Rock Warrior"
   - Saves to: `label` field + `last_label_regeneration` timestamp
   - 24-hour cooldown per member

2. **Profile Generation** (`generateMusicTaste`)
   - Generates music taste description only (3-4 sentences)
   - Analyzes genre preferences, mainstream vs indie, artist origins
   - Saves to: `music_taste_description` field + `last_music_taste_update` timestamp
   - 24-hour cooldown per member

**User Access:**
- Click **✎ (edit)** button next to member name on Voting page
- Opens member management modal with:
  - Rename functionality
  - With no nickname and no profile yet: one **Generate nickname + profile** button (both from one call, via `regenerateMateProfiles([id])`)
  - With only one of the two (older data): a button for the missing one
  - Once both exist: **🏷️ Regenerate Nickname** (label only) and **✨ Regenerate Profile** (music taste description only)
- Separate 24-hour cooldowns for each generation type
- Requires all 10 picks, for every role (`hasFullTopTen` in `src/utils/fullTopTen.ts`; `generate-profile` counts the saved votes too). Profiles made before the rule stay
- **Regenerate AI profiles** under Who's playing (`regenerateMateProfiles` in AppContext) redoes nickname + profile for every mate on the list with all 10 picks, one at a time with unique labels, skipping mates on either cooldown (`canRegenerateMateProfile`)
- **Generate new AI profiles**, before it, runs the same thing for only the mates with neither a nickname nor a profile (`matesNeedingProfile`); it hides when there are none, and Regenerate hides until someone has one. Both hide for a player with `maxMates` 0 and only themselves (`showProfileButtons`); they use Manage member
- Only the Admin can clear cooldowns (Settings → AI Prompts → Reset rate limit). `supabase-add-cooldown-guard.sql` adds a trigger on `member_profiles` that stops anyone else winding a timestamp back or saving inside the 24 hours, and `generate-profile` refuses a single-mate call on cooldown (429) for everyone but the Admin

**Data Flow:**
1. User clicks generation button in `VotingInterface.tsx` modal
2. Client calls `generateLabel()` or `generateMusicTaste()` from AppContext
3. AppContext invokes Supabase Edge Function via API utility
4. Edge Function calls Anthropic API with structured prompts
5. Response parsed and returned to client
6. Database updated via Supabase client
7. Real-time subscription updates UI automatically

**Prompt Engineering:**
- **Label Generation**: Creative, specific labels based on actual picks (not generic) - avoids "Triple J" and "Indie Darling"
- **Music Taste Analysis**: Focuses purely on genre, mainstream vs indie, and artist origins (Australian vs International)
- **Existing Labels**: Passed to avoid duplicate labels across members
- **Cheeky Aussie Tone**: Natural slang (mate, reckon, ripper, bloody) without overdoing it

**Key Features:**
- Analyzes genre preferences (indie vs mainstream) inferred from artists
- Identifies artist origin patterns (Australian-heavy, international mix, etc.)
- Generates unique, creative labels specific to member's picks
- Cheeky Aussie personality with friendly roasting
- Independent cooldowns allow nickname and profile to be regenerated separately
- Graceful fallback if API key not configured

**Deployment:**
```bash
# Set API key as Supabase secret
supabase secrets set ANTHROPIC_API_KEY=your_key_here

# Deploy edge function
supabase functions deploy generate-profile
```

Merging to `main` also redeploys `generate-profile` and `send-push` (the functions in `supabase/config.toml`, through Supabase's GitHub link). `players` and `triplej-countdown` have to be deployed by hand, and SQL files are always run by hand.

**Cost Considerations:**
- Only runs on-demand (per-member button clicks)
- ~$0.01-0.05 per generation
- Separate 24-hour cooldowns prevent excessive usage
- App fully functional without this feature

### Podium Quips System
Dynamic, humorous commentary displayed on the home page during the countdown.

**Implementation:**
- **Location**: `src/data/podiumQuips.ts`
- **Quips for positions 1-100**: Complete coverage of Hottest 100 countdown
- **Position 101**: Special grand finale quip celebrating overall winner across both countdowns
- **Display Logic**: `standingsQuip()` in `src/utils/standingsQuip.ts`, used by `PublicHome.tsx` and `TVMode.tsx`. At #1 and #101 it also names everyone on zero (`zeroScorersLine`), keeping mates whose picks missed apart from mates who never picked

**Quip Types** (5 types per position):
1. **update**: Normal leaderboard state (leader vs loser with margin)
2. **twoWayTie**: Two members tied for first place
3. **threeWayTie**: Three members tied for first place
4. **noScore**: Everyone has 0 points
5. **soloPodium**: Only one person has points, everyone else at 0

**Selection Priority**:
1. Three-way tie
2. Two-way tie
3. Solo podium (only one person has points)
4. No score (everyone at 0)
5. Normal update

**Display Rules**:
- Hottest 100 (positions 100→1): Shows quips for every position
- Hottest 200 (positions 200→102): No quips shown
- Position 101 only: Shows grand finale quip when revealed (overall winner across both countdowns)

### "You", pickers and sharing on Home
- `useMyMate()` (`src/hooks/useMyMate.ts`) is the mate using this device, shared with the alerts sheet's "Which mate are you?" (localStorage only, with the login it was chosen under). `useMyMateForLogin()` (App) resets it when a different login signs in: a login that added exactly one mate is that mate (`useKnowsMyMate()`: the alerts sheet doesn't ask; not the shared Host; the Admin can still choose another), a player with several starts as their own mate, anyone else keeps a saved mate only if that login added them. It's changed with the "This is me" checkbox (`ThisIsMe.tsx`) in the edit mate popup on Mates & Picks, never on Home; hidden from players with one mate. Home shows `MyStanding` once results are in ("You're 3rd · 140 pts"; "Not you?" only for logged-out visitors), highlights your leaderboard row and your picks
- `HomeLeaderboard.tsx` is the single Home leaderboard (rank arrows from `rankMovesSinceLastSong` in `src/utils/ranks.ts`, worked out from results so every device agrees). `PickerChips` + `pickersBySong` show who picked each song in Latest Entries; `CurrentSongCard` takes `pickedBy`
- On phones the podium is hidden (the leaderboard shows the top 3) until the final Winners podium
- `ShareTop10Button` draws a mate's top 10 as a PNG (`src/utils/shareCard.ts`, loaded on first tap) for two buttons: Save image (downloads it) and Share (share sheet, hidden where the browser can't share files)

### Installable App (PWA)
- Manifest and icons: `public/manifest.webmanifest` + `public/icons/`; iPhone meta tags in `index.html`
- `src/utils/installPrompt.ts` is the single `beforeinstallprompt` handler (`installPromptStore`, `promptInstall`, `isInstalledApp`, `isIos`, `isAndroid`). Chrome on Android may hold back its install offer until the site has had some use, so until then the bar shows browser-menu steps instead of an Install button. `InstallBar.tsx` (Home bar + footer link) and TV mode's Install button both use it
- Service worker: `pwa/service-worker.js`, written to `/sw.js` by the `serviceWorker` plugin in `vite.config.ts` with a per-build version and the main entry's shell to precache. Network-first for the page, cache-first for hashed `/assets/`, never touches other origins (Supabase, album art, stream), `/tv/` or `/cast-receiver.html`. Registered in production builds only (`src/pwa/registerServiceWorker.ts`)
- Song alerts are phones and tablets only (`useIsMobile`, `src/hooks/useIsMobile.ts`; desktops never fire them). A bell in the header (crossed out when off, next to the menu button) opens `AlertsPanel.tsx`, a bottom sheet with the on/off switch, "Which mate are you?" (saved on the device, for pick alerts) and a note that alerts are for this device only
- Song alerts use `registration.showNotification` when a service worker exists (required on Android Chrome and iOS home-screen apps)
- Web push (alerts with the app closed): turning alerts on also subscribes the phone (`src/utils/push.ts`, saved through the `save_push_subscription` RPC from `supabase-add-push.sql`). After each countdown write, AppContext calls `requestPushSend()`, which invokes the `send-push` edge function (Admin/Host only). It plans alerts with `supabase/functions/_shared/pushPlan.ts` (same rules as `useResultNotifications.ts`, change both together), dedupes through `push_log`, and the service worker's `push` handler shows them unless the app is on screen. While push is active the in-app alerts stand down. The function makes its VAPID key pair on first use and keeps it in `push_config` (service role only); phones fetch the public key from it (`{ action: 'public-key' }`). `brand.push` turns push off
- Reminder about an hour before: pg_cron job `remind-before-countdown` (`supabase-add-countdown-reminder.sql`, uses pg_net) calls `send-push` with `{ action: 'reminder' }`. That action needs no login, so it checks the 60 to 20 minute window itself and claims a `reminder:<start time>` key in `push_log`. Wording is `reminderFor` in `pushPlan.ts`, which the in-app alert uses too

### Mate Avatars
- `family_members.avatar_path` points at `<mate id>/<file>.webp|jpg|png` in the public `avatars` storage bucket (`supabase-add-avatars.sql`: a CHECK keeps the path inside the mate's folder; storage write rules use `can_change_avatar()`: Admin/Host any mate, players only mates they own). The Picture section hides until the column exists (`avatarsAvailable`)
- `MateAvatar.tsx` draws the picture, or the fallback (initials on a water circle with bubbles, colours from `fallbackAvatar()` in `src/utils/avatar.ts`, same on every device). Use it wherever a mate's name shows; sizes are set with `--avatar-size` (placements in `_avatars.scss`)
- `AvatarEditor.tsx` (Manage mate modal): photo upload with drag + zoom crop, or a DiceBear cartoon (`src/utils/avatarStyles.ts`, styles lazy-loaded, credits in `AVATAR_CREDITS`; keep them when changing styles). Both go through `src/utils/avatarImage.ts` (256px square, WebP or JPEG) and `setMateAvatar`; `removeMateAvatar` goes back to the fallback. Each upload gets a new file name and the old file is deleted
- Leaderboards (Home, Leaderboard page, Archive) use `RankAvatar.tsx`: rank number over the faded avatar in one circle (fallback drawn without initials, `noInitials`)
- `tv/index.html` (old smart TVs) doesn't show avatars

### App Icon Upload
- Settings → Style (`AppIconSetting.tsx`) uploads an icon; `src/hooks/useAppIcon.ts` resizes it to a 256px square PNG on the menu bar colour and stores it as a data URL in `app_settings` (`app_icon`), cached in localStorage
- `startAppIconSync()` (called in `main.tsx`) swaps the `icon` and `apple-touch-icon` links for everyone. The manifest (Android/desktop install icon) stays on `public/icons/`

### Member Groups ("Parties" in the UI)
- Shown to users as **Parties** (code, tables and the `?group=` param keep the name "group"). Managed on the Mates & Picks page (`voting` tab) below the mates card (`PartyManager.tsx`, rendered by `VotingInterface.tsx` always for Admin/Host, who can make empty parties, and for players only when there are more than two mates or a party already exists; a player's party needs at least 3 mates, `MIN_PARTY_MATES`), and on its own **Parties** page in the menu (`#parties`, Admin/Host only; players are sent to Mates & Picks); data loaded/saved in `AppContext` (`groups`, `saveGroup`, `removeGroup`, `groupsAvailable`)
- `useGroupView()` (`src/hooks/useGroupView.ts`) is the single source for the selected group and `visibleMembers`; public views build their leaderboard from `visibleMembers`
- Several parties can be ticked at once (`GroupMenu.tsx` checkboxes): `selectedGroups`, with `visibleMembers` = anyone in any of them, once (`membersInGroups`). `selectedGroup` is only set when exactly one is ticked, so Mates & Picks treats several as no party (Who's playing on All parties, and the add form asks for a party)
- Home hides `GroupMenu` from logged-out visitors until the countdown starts (`showPartyMenu` in `PublicHome.tsx`)
- Selection is shared across components, stored in localStorage and the `?group=<slug>[,<slug>…]` URL param (TV mode, Cast and `tv/index.html` read it on load; `groupKey` from `useGroupView` is the comma list)
- Group features hide themselves when the tables don't exist (`groupsAvailable === false`)

- **Hidden parties** (`groups.hidden`, `supabase-add-hidden-parties.sql`, switch for Admin/Host only in `PartyManager.tsx`, hides until the column exists: `groupsHiddenAvailable`): RESTRICTIVE select policies on `groups`, `group_members`, `family_members`, `votes`, `member_profiles` and avatar listing drop rows in `private.hidden_groups()` / `private.hidden_mates()` for everyone but logins with a mate in the party, its maker, Admin and Host. A mate also in a visible party stays visible. Never add a public view, RPC or service-role reply that names mates without leaving out `mates_hidden_from_public()` (`send-push` does). `party_visibility` is a one-row table whose change tells open screens to refetch; AppContext also refetches on login and logout. Archives are public, so `archiveAndReset` saves `publicSeason()` there and the full season in `archive_private` (Admin/Host)
- **TV passes** (`supabase-add-tv-passes.sql`, undo `supabase-remove-tv-passes.sql`): a Chromecast isn't logged in, so casting a hidden party has the phone call `make_tv_pass(parties)` and send the pass with the group (`cast.ts`). `cast-receiver.html` keeps it as `window.fairestTvPass`; `fetchWithTvPass` (`src/utils/tvPass.ts`) sends it as `x-tv-pass`, which `private.hidden_groups()` accepts from logged-out readers for 3 days. Realtime can't carry it, so AppContext polls mates each minute on such a TV. TV mode and `/tv` show nobody and say so when the asked-for party can't be seen (`partyMissing` / `partyUnavailable`), never everyone

### Showing TV Mode on a TV
- **Cast**: `TvScreenControls.tsx` adds Cast / Full screen / "Show on your TV" buttons to TV mode (they fade when idle). `src/utils/cast.ts` loads Google's Cast sender SDK only when `brand.castAppId` (or `VITE_CAST_APP_ID`) is set and the browser is Chrome/Edge. The receiver is `public/cast-receiver.html`, registered in the Google Cast developer console as a Custom Receiver; it iframes `/?receiver=cast#tv` and takes the group over the `urn:x-cast:au.fairest100.tv` channel. `?receiver=cast` hides the on-screen controls. To stop Google TV's screensaver, the receiver plays `public/cast-keepawake.mp4` (silent, 10 min, TV background colour) on repeat through the CAF player into a hidden `<video>`; the service worker leaves `/cast-*` alone.
- **fairest100.au/tv**: `tv/index.html` is a second Vite entry. Modern browsers redirect to `/#tv`; old smart-TV browsers stay on a self-contained ES5 leaderboard that polls Supabase REST every 15s (no WebSockets, no Tailwind). It repeats the scoring rules from `scoring.ts`, so change both together. `?lite` / `?full` force a view; `?group=` works.
- **Fits one screen**: at 1024px and wider, TV mode is exactly one viewport (no scrolling) inside an overscan safe margin (`--tv-safe-y/x` in `_tv.scss`). `html.tv-display` (set by `TVMode.tsx`) scales the root font size with the screen (16px at 1080p), so every rem scales. `useFitToBox` (`src/hooks/useFitToBox.ts`) shrinks the song column, the standings column or the pre-countdown block with a transform if it still overflows (`fillWidth`, for the standings, lays the shrunk block out wider so it still fills its column). The list under the podium is never three columns (Carl's call, 27 Dec 2026: they look tied to the podium steps). Layout (`TVMode.tsx` + `TvLive.tsx`, styles in `_tv.scss`): album art bleeding off the left edge behind a huge position number (`TvNowArt`/`TvNowPlaying`), podium + frameless standings on the right (`TvStandings`, `TvRecent`), the climb to #1 bars along the bottom (`TvClimb`), logo in the top corner. No headings or boxes, no backdrop-filter. `tv/index.html` mirrors the layout (art, big number, podium, climb bars) and fits with a 5% margin and `fitToScreen`. Test at 1920×1080, 1366×768 and 1280×720.
- **PWA**: `public/manifest.webmanifest` + `public/icons/` make the site installable (see Installable App above for the service worker). TV mode also holds a screen wake lock (`useWakeLock`) for AirPlay mirroring from a phone.

### Archive System
Preserves completed years' data and allows viewing historical results.

**Database Schema:**
- Table: `archives`
- Stores: year, archived_at timestamp, full data snapshot (JSONB)
- Unique constraint on year

**Functionality:**
- **Archive & Reset Button**: Appears in Settings > Data tab once the Hottest 100 is complete (the Hottest 200 can be partial or empty)
- **Year Configuration**: User specifies which year to archive (defaults to previous year)
- **Data Preserved**: Songs, members, votes, countdown results, profiles, parties
- **Archive Page**: New tab appears in navigation when archives exist
  - Year selector dropdown
  - Full leaderboard with rankings
  - Complete Hottest 100 results (positions 1-100)
  - Complete Hottest 200 results (positions 101-200)
- **Multi-year Support**: Unlimited archives, one per year

**Archive Workflow:**
1. Hottest 100 complete (100 results); Hottest 200 optional
2. Archive & Reset button appears in Settings
3. User selects year to archive
4. Two-click confirmation with warning
5. All current data saved to archives table
6. All current data cleared from main tables
7. App ready for next year
8. Archive tab appears in navigation

**Implementation Files:**
- `src/components/Archive.tsx` - Archive viewer
- `src/context/AppContext.tsx` - `archiveAndReset()` function
- `supabase-schema.sql` - Archives table schema

## Important Constraints

- Mate names are at most 20 characters (`MAX_MATE_NAME_LENGTH` in `src/utils/mateName.ts`); the `players` function and `supabase-limit-mate-names.sql` (trims new or renamed names) repeat it
- Members can have exactly 0-10 votes (enforced in UI)
- Vote ranks must be 1-10
- Countdown positions: 1-100 for Hottest 100, 101-200 for Hottest 200
- Song deletion cascades to votes and countdown_results (foreign key constraints)
- All database IDs are UUIDs generated by Supabase

## Testing & Debugging

- Check browser console for Supabase errors
- View data in Supabase Table Editor
- Test real-time: Open app in multiple browser windows/tabs
- Network tab: Monitor Supabase API calls and WebSocket connections
