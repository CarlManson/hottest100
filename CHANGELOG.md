# Changelog

## [Unreleased] - 2026-12-28

### Action needed
- Nothing right now. Every SQL file this version needs has been run (`supabase-add-countdown-reminder.sql` on 27 Dec 2026)

### Added — A picture for shared links
- Sharing the site (or a join link) on Facebook, Messenger and the like now shows the Fairest 100 logo over the wall of album covers, with a one-line description. Made by `scripts/build-share-image.py`

### Changed — Parties is in the main menu
- **Parties** is now its own page in the main menu, after Mates & Picks, instead of a tab in Settings. As before, only the Admin and Host get it; players still manage theirs on Mates & Picks
- "Manage parties" in Settings → Players → Join links opens the new page
- The Host's Settings now goes straight to the countdown date, as that's all that's left there
- The menu bar tightens up a little on smaller laptops so the extra item fits

### Changed — Face-off rules only step in at the end
- With a limit on songs by the same artist, all of an artist's songs now play on the same terms until the ten is worked out, so the one behind gets every chance to pass the one in front. Before, it could get slightly fewer matches
- Places shown after a pick are on results alone; the rules show on My order
- A song is no longer offered up for removal just because its artist has a better one

### Added — Rules for your ten in Face-off
- A Rules button in Face-off and on My order, all off to start with: up to 2 songs or just 1 by the same artist, at least 5 Aussie songs or every Aussie song first, and leaving out Like A Versions
- You still pick whichever song you like more. The rules only decide which songs make the ten, so switching one off puts things back to what your picks say
- Collabs count for every artist on them, locked songs stay at their number, and My order says why a song was kept out. If My list is too short for the rules, the last spots go to the next best songs
- With rules on, Face-off spends its close calls on the songs that can still make the ten. Rules are remembered on the device

### Added — Save a song on Spotify before Face-off takes it out
- When Face-off asks to take out a song that keeps losing, the question now has Spotify's player (or the Spotify link, where the player can't show), so you can save the song before it goes. Songs with no Spotify link don't show it

### Added — Save a song to Spotify's Liked Songs
- Open a song's row (or its popup in My list) and Spotify's small player is there. If you're logged in to Spotify in the same browser, its + saves the song without leaving the page. If not, the + opens the song on Spotify, as the links do
- **Hide player** puts it away, and the device remembers. **Show player** brings it back. The "Hear it all on Spotify" button only shows when the player doesn't, as the player opens Spotify too
- Only in Chrome and browsers built on it. Safari (every browser on an iPhone) and Firefox don't let logins reach a player inside another site, so they keep just the link

### Added — Face-off cheers
- Some winning songs now get a random cheer, such as "Banger!", "Pure gold!" or "Crowd goes wild!". About half do while the songs are on their first games, then about one in seven. Bigger moments (a new level, a new number 1, an upset, a streak) still come first

### Fixed — Face-off calling early picks an upset
- "Upset!" now waits until both songs have had at least two results, and the song that lost was clearly ahead on them. Before, it could show for any pick in the first round, going by where songs happened to start in the list

### Added — Hear the whole song on Spotify
- In Song Explorer, Mates & Picks, a mate's top 10 and Crowd Favourites, tap a song's name to open its row. It shows the whole title and a button to hear the song on Spotify. In My list, tapping a song opens its popup, which has the button too
- Listen through has the button in the top right of the cover
- Face-off's order shows a small link beside the artist's name. Tapping a link stops the clip
- During the countdown, Home always shows the link for the song playing now
- The links come from triple j, which has one for 968 of the 1,016 songs. The rest, mostly Like A Versions, show no link

### Added — Face-off offers to take out songs that keep losing
- When a song below your ten loses three in a row, and you have more than ten songs, Face-off asks if you want to take it out of My list. Keep it and it only asks again after three more losses in a row. Back returns a song you've just taken out
- Taking a song out never loses progress: the picks you made with it still count, so there are fewer left to a good order

### Changed — Smaller bracketed text in Listen through
- "[Ft. …]" and other square-bracket extras at the end of a title sit on their own line, a bit smaller than the song's name

### Added — Song Explorer: Listen through and Face-off with the phone sideways
- **Listen through:** the cover fills the left side, about two and a half times as wide as it was, with the song and the buttons down the right. A swipe works anywhere but on a button
- **Face-off:** the covers sit side by side, about half as big again, with each song's name on the outside
- Nothing drops off the bottom of the screen any more, including the How it works steps. Turning the phone part way through keeps your place

### Added — The final commentary names everyone on zero
- When the #1 lands (and at #101 after a Hottest 200), the line under the standings on Home and TV mode also names mates whose picks all missed, and mates who never picked a song

### Changed — TV mode's standings use the whole width
- With more than 10 mates under the podium, the list goes four across (five or six for very big parties) and fills the space beside the song, with bigger text. It's never three across, which looked like each column belonged to the podium step above it
- In that list, winner tips that have landed show just the result ("#2 +20") when there's no room for the song's name, and four-digit Hottest 200 scores no longer cover them

### Fixed — Hard-to-read scores halfway through the Hottest 200
- Scores and picker names turned dark blue on dark blue around #150. The blues and violets are brighter now on TV mode, Home and fairest100.au/tv; the other colours haven't changed

### Fixed — Long titles and the #1 quip on Home and TV mode
- "[Ft. …]" and other square-bracket extras at the end of a title sit on a smaller line under it, so long titles aren't cut off (fairest100.au/tv too)
- The quip for the #1 song shows in full on TV mode

### Added — A pre-show on the TV on countdown day
- For the last 12 hours, TV mode shows slides under the timer: crowd favourites, who's tipped what, the two mates who think most alike, and whoever's list is most unlike anyone else's. It's all from the party on the TV
- A mate gets their own slide only when there's something worth saying about their top 10, such as three songs by one artist, all ten Australian, or a winner tip they left out of their own list. With nothing worth showing, the list of names stays
- **Last call:** in the last 2 hours, the TV names anyone short of 10 songs or without a winner tip
- **Final minutes:** the timer heats up through the colours over the last 10 minutes, the last minute is one big number, and the last 10 seconds fill the screen
- Settings → Event has a link to try it before the day (`/?preshow=12#tv`, any number of minutes). It works when cast too

### Added — A reminder an hour before the countdown
- Phones with song alerts on get a reminder about an hour before, saying what that mate still has to pick, and which of their other mates aren't finished. Undo with `supabase-remove-countdown-reminder.sql`

### Changed — TV mode's timer is bigger before the countdown
- The timer is much bigger on a TV, and stays that way however many mates are in
- With more than 8 mates, the names spread across the whole screen in 3 to 5 columns, with each nickname under the name. The logo moves to the corner to make room
- The timer no longer runs off the sides on phones

### Fixed — Initials off-centre on some TVs
- The letters in the round avatars sat to one side on a real TV when the list was long. They're drawn a different way now

### Fixed — Casting a hidden party showed other parties' mates
- The TV isn't logged in, so it couldn't see the hidden party and showed everyone else instead. Now the phone gives the TV a pass for just the party being cast, which works for 3 days. Undo with `supabase-remove-tv-passes.sql`
- If a TV still can't see the party it was asked for, it says so and shows nobody. That goes for fairest100.au/tv too
- The TV waits for the phone to say which party to show, so other mates don't flash up first

### Changed — Clips in Face-off pick up where you left them
- Play one song, then the other, and going back to the first carries on from where it stopped instead of starting over. A new pair always starts fresh

### Changed — Song Explorer suits the device you're on
- On touch screens, songs in My list no longer have an x, because swiping left does that. It's still there for screen readers, and the Move popup has **Take it out of my list**
- With a mouse or keyboard the x stays, and songs under All songs now have a reject button too (it shows on the row you're on). Before, rejecting there needed a drag
- Face-off mentions its arrow keys on computers

### Added — Reset for Face-off
- Face-off has a **Reset** button beside the tip under the covers, and one at the bottom of My order. It forgets every pick so all songs start level again, with a warning first. My list keeps the order it's in, and locked songs stay locked

### Changed — Fairer turns in Face-off
- No song gets left behind any more. Songs near number 10 still come up most, but one that lost its first two matches now gets more chances, which puts the whole list in better order. Picks already made still count

### Changed — Bigger covers in Face-off on phones
- The two covers now sit one above the other on phones, so each is over a third wider. Short phones, and phones held sideways, keep them side by side, where they're bigger

### Added — Lock songs in place in My list
- In Song Explorer's My list, swipe a song left to take it out, or right to lock it at its number (drag with a mouse on a computer). Both have an Undo
- A locked song has a gold outline and a padlock. Everything else moves around it, and it sits out Face-off. Tap the padlock or swipe right again to unlock it

### Changed — Face-off ignores the order you started with
- Every song now starts level, so only your picks decide the order. Before, songs that happened to start at the top had a big head start. Songs you haven't compared yet stay where they are

### Added — The database stays awake all year
- Supabase pauses free projects that go quiet for a week. A scheduled GitHub job now reads from the database every four hours so that doesn't happen between countdowns, and GitHub emails the repo owner if the database stops answering
- The privacy policy mentions the new weekly private backups, which never include passwords

### Changed — docs brought up to date
- README and CLAUDE.md give the right points (1 to 100 during the Hottest 100, then 100 more each once the Hottest 200 starts), and cover hidden parties, limited join links, choosing several parties and what to update each season
- The player guide covers Song Explorer, limited join links and the **This is me** tick box
- SUPABASE_SETUP no longer says the database is open to anyone: an old copy of its second half is gone. It and the README said the free plan has daily backups, which it doesn't
- DEPLOYMENT describes how the live site deploys, and the CSS docs describe the current styles instead of the January 2026 ones

### Changed — Auto-fill checks triple j's main page first
- On countdown day, the Countdown page's auto-fill now looks at triple j's main Hottest 100 page first, where songs are expected to appear as they play, then the year's results pages. It also copes if triple j lists the songs in a different part of the page than last year

### Changed — Simpler scoring explanation
- The scoring text on Home, the Leaderboard page and in the family guide now explains just the Hottest 100 (1 point at #100, up to 100 for #1), then says the game continues with the Hottest 200. The Leaderboard page explains the Hottest 200 points once it starts. The points haven't changed

### Added — Copy songs between My list and a mate's picks
- In Song Explorer, **Send my ten to a mate's picks** can now replace their picks or add to them. Adding shows both sets of songs with tick boxes, fills any empty spots for you, and never goes past ten
- **Bring in a mate's picks** copies them into My list: at the bottom, at the top, or instead of what's there. Songs you already have aren't doubled up, rejected ones come back, and you can undo it. Their picks don't change
- If you look after more than one mate, the popup shows whose picks you're using, with a dropdown to switch, and the button that changes someone's picks has their name on it
- Mates & Picks has **Get from My list** and **Copy to My list** under each mate's top 10
- All of this is for people who are logged in, until the countdown starts

### Changed — Song Explorer gets its own look
- Song Explorer now looks like a gig poster at night: a slanted plum and teal backdrop, a big yellow title, a pink All songs side and a blue My list side, and yellow buttons. Listen through and Face-off match, and so does its section on Home

### Changed — Listen through in Song Explorer
- Swipe a song forward (to the left) to reject it, tap the cover to add it, or tap **Skip for now** to leave it for later. Swipe the other way to go back and undo your last answer. There are buttons and keys for all of them
- A swipe that starts at the side of the screen, which phones treat as "back", now rejects or undoes like any other swipe instead of leaving Listen through. In Face-off, and with a phone's back button, you have to go back twice to close it
- A **How it works** screen with swipe pictures comes up the first time you open Listen through on a device. The info button at the bottom brings it back
- In All songs, swipe a song either way to reject it too. The row uncovers what's about to happen, then a message says what changed, with an Undo button. Swiping a rejected song brings it back
- With All songs sorted by artist, swiping left rejects every song by that artist, and swiping right rejects just the one. Their songs already in your list stay there
- Songs in your list can't be rejected. Take them out first
- All songs is tidier: sorting, filters, the Hide rejected songs switch and Reset now sit behind one **Filter** button beside the search. "Only show" filters you've switched on show under the search, and a tap switches one off. The swiping tip goes away once you've done it
- A small **Top** button appears once you're a screen or so down All songs or My list, and takes you back up to the search
- **Reset** (under Filter) brings back every rejected song and empties My list. It says what will go before you confirm, and you can undo it
- Songs play in random order unless you tap **Play in order**
- Rejected songs are crossed out and marked in All songs, with a **Hide rejected songs** switch (under **Filter**) that your device remembers. Adding one brings it back
- Skipped songs, and clips left to run out, go to the back of the queue and come round again, so it only finishes once you've added or rejected everything. If nobody answers for a whole round, it stops playing
- The cross in My list just takes a song out, without rejecting it
- Songs rejected without logging in now move to your account as well

### Changed — New heading font
- Headings and big numbers now use **Protest Strike**, a gig-poster font that suits the logo better than Archivo did. It's on every page, TV mode, mate avatars and the saved top 10 picture
- The font comes from the site itself instead of Google, so visitors' browsers no longer contact Google Fonts. The privacy policy says so too

### Changed — My list in Explorer
- Explorer is now called **Song Explorer** everywhere on the site. On phones its Songs tab is now **All songs**
- When you're logged in, Home shows a small Song Explorer link under the timer instead of the big section
- The privacy policy explains what happens to a list made without logging in, and when lists are wiped
- **Can't decide? Face-off** now sits at the top of the list, with the two songs either side of number 10
- **Make these my votes** is right under your ten, and **Copy my list** is below the whole list with a small Copy button at the top
- Cull round is gone

### Added — Explorer for everyone
- Explorer works without logging in. The list, what you've heard and your Face-off results stay in your browser, and move to your account when you log in or join there. If the account already has a list, new songs go to the bottom of it
- Sending your ten to your votes still needs a login. Visitors get **Copy my list** as the main button instead
- Home has its own **Song Explorer** section while the countdown timer is running, and a small countdown to triple j's voting closing. The section stays after voting closes

### Added — Copy my list in Explorer
- **Copy my list** copies your songs in order as plain text, with a gap under number 10, to share or have beside you when you vote on triple j

### Added — Listen through and Face-off in Explorer
- **Listen through** plays the clips one after another with two buttons, Skip and Add. It follows the search, sort and filters on the page, can shuffle, and picks up where you left off on any device. There's a **Not heard yet** filter too
- **Face-off** puts two songs up against each other and you tap the one you like more. Nobody gets knocked out: winners gain weight, losers drop some, and beating a higher song counts for more. It keeps going for as long as you do. The levels run from Sound check to Encore, which is where your order can be trusted (two picks for every song in your list), and after that it favours the close calls around number 10. It calls out upsets, winning streaks and new number 1s, and shows each song's place only after you've picked
- **My order** shows the list with arrows for what moved and what crossed the line, and you can go back to the old order. Picks are remembered, so you can stop and carry on later
- Moving a song by hand beats its old Face-off results
- Both can go back a step, and work with the arrow keys on a computer

### Added — Explorer
- A new page for anyone logged in: go through every song, save as many as you like to **My list**, and put them in order by dragging. A line under number 10 shows which songs are in your ten
- Search, sort, and filters for Aussie songs, Like A Versions and songs not in your list yet
- **Paste a list** adds songs you've already chosen somewhere else, from typed lines or Spotify song links. It shows what it matched before adding anything
- Songs can also be moved to the top, into the ten or to a number. Cut songs go to a pile you can put them back from, and every change can be undone
- **Make these my votes** shows what goes in and what comes out before it changes a mate's picks, and can tip your number 1 as the winner too
- Lists save as you go, follow your login to any device, and are private: nobody else can see them, the Admin included. They lock when the countdown starts, and Archive & Reset clears them
- Players on limited join links who save 10 or more songs keep their spot for 48 hours after their last change. Changing a shorter list restarts the usual 6 hours
- A song someone added stays while it's in anyone's list

### Added — say which mate you are any time
- On Mates & Picks, the pencil next to a mate has a **This is me** tick box, which can be changed any time. The "You" tag shows on that mate in the list. Home only shows your standing once results are in, and logged-out visitors get **Not you?** beside it to clear a wrong one
- A login that has added just one mate starts as that mate, the Admin included. Players with one mate don't see the tick box, because there's nobody else they could be

### Fixed — logging in as someone else kept the old "You"
- The mate marked as "You" is saved in the browser, and it stayed put whoever logged in, so the Admin could show up as a mate picked there earlier. Logging in now makes a player their own mate, and clears the choice for the Admin and Host unless that login added the mate. A choice made while logged in still sticks

### Added — save a top 10 as an image
- A mate's profile has **Save image** beside **Share**, because Android's share sheet has no way to download the picture. Browsers that can't share pictures only show Save image
- The picture's title no longer sits on top of the logo

### Changed — no list AI buttons for players on their own
- Players whose join link allows no extra mates don't see the Generate and Regenerate AI profiles buttons under Who's playing. They make their own from the pencil next to their name

### Added — generate only the missing AI profiles
- **Generate new AI profiles** sits before Regenerate under Who's playing. It only does mates with all 10 picks and no nickname or profile yet, and leaves everyone else's alone. It hides when nobody is missing one

### Changed — AI profiles need a full top 10
- AI nicknames and profiles can only be made for mates with all 10 picks in, for everyone including the Admin. The Regenerate AI profiles button under Who's playing covers only those mates and says how many are left out
- Manage mate says how many picks someone has when they're short. Profiles made before this stay as they are
- The `generate-profile` function checks the saved picks too

### Changed — logging in goes to Home once you've picked
- Logging in from Home opens Mates & Picks only for people who haven't picked anything yet. If any mate they added already has a pick, they stay on Home

### Changed — no party menu for visitors before the countdown
- Logged-out visitors no longer see the party menu on Home until the countdown starts, because there's nothing on the page for it to filter. Anyone logged in still sees it

### Changed — everyone is always in a party
- Join links need a party. A link whose party was deleted (or cleared by Archive & Reset) says so in Settings and lets nobody in until it gets a new one
- Adding a mate always asks for a party: "No party" is gone from the "Add to" list on Mates & Picks. The mate and their party save together, or not at all
- Nobody can leave, or be taken out of, their only party, and a party can't be deleted while it's the only one for someone in it. The message names who to move first
- Enforced in the database by `supabase-require-party.sql`. Hidden parties count. Undo with `supabase-remove-require-party.sql`

### Added — hidden parties
- Admin and Host get a **Hidden party** switch when making or editing a party. The party and everyone in it then only show to people logged in with a mate in it, whoever made it, and the Admin and Host
- The database enforces it (`supabase-add-hidden-parties.sql`): names, picks, tips, pictures and AI write-ups aren't sent to anyone else, so logged-out Home, TV mode, Cast and fairest100.au/tv leave them out too
- A mate who's also in a party that isn't hidden still shows to everyone; the switch lists who that is
- Open screens update as soon as a party is hidden or shown, and when someone logs in or out
- Archive & Reset leaves hidden parties out of the public archive and keeps the full season in `archive_private` for the Admin and Host
- Undo with `supabase-remove-hidden-parties.sql`

### Added — privacy policy
- A **Privacy policy** link in the footer opens a plain-English popup (`PrivacyModal.tsx`) that anyone can read without logging in. It covers what the site stores, what's public, who else handles it and how to get removed, and tells people not to reuse their normal password
- The Join screen says the same under the password box, where people choose one

### Added — retype password when joining, and a Show button on passwords
- The Join screen asks for the password twice and won't go ahead until they match
- The password boxes on Join and Log in have a Show/Hide button (`PasswordInput.tsx`). On Join it shows or hides both boxes together

### Changed — limited join links need 2 picks, and the song list can't be flooded
- A spot on a limited link is now only kept with at least 2 picks. One pick, or just a winner tip, isn't enough: 6 hours after joining or last changing a pick, the login is removed
- Changing picks can no longer clash with the clean-up: removing a pick restarts the 6 hours too, so nobody can be removed in the moment while their picks are being saved
- People on restricted links (limited mates, or kept in a party) can't add missing songs any more. Other players can add 5 each at most; Admin and Host have no limit
- Songs added from Mates & Picks that nobody has picked or tipped for a day are removed. Songs added in Settings never are, and it stops once the countdown starts

### Added — no picks after 6 hours frees the spot (limited join links)
- People who joined with a link that limits how many mates they can add are removed (login and mates) if they've picked nothing for 6 hours. Their spot on the link opens up again and they can rejoin
- Anyone with even one pick or a winner tip stays. Ordinary links, Admin and Host are never touched, and it stops once the countdown starts
- Mates & Picks tells them the deadline until they pick something, and the join link form says so when mates are limited
- Runs in the database every 15 minutes. Undo with `supabase-remove-idle-player-cleanup.sql`

### Changed — mate names are 20 characters at most
- Every name box (adding a mate, renaming one, the Join screen) stops at 20 characters (`MAX_MATE_NAME_LENGTH` in `src/utils/mateName.ts`), down from 40, so names fit leaderboards and TV mode
- The `players` function trims a new player's name to 20, and `supabase-limit-mate-names.sql` trims any new or renamed mate in the database. Names already longer stay until someone renames them

### Changed — Crowd Favourites needs two or more picks
- Home's **Crowd Favourites** now lists only songs picked by at least two mates (`MIN_CROWD_PICKS` in `MostPickedSongs.tsx`). A song only one person picked no longer shows
- The section stays hidden until at least one song is shared, before and during the countdown. TV mode doesn't use this list

### Changed — Who's in: crown sits on the end of the progress bar
- On Home's pre-countdown **Who's in** list, the winner-tip crown now sits in a small gold circle on the end of each mate's progress bar, overlapping it a little, instead of after the name and nickname, where it could wrap onto its own line on phones
- A long name now stays beside its avatar and trims with "…" rather than dropping under it

### Changed — first AI profile makes the nickname and write-up together
- In Manage mate (Mates & Picks), a mate with no AI nickname and no profile now gets one **Generate nickname + profile** button that makes both at once
- Only once they have both do the separate **Regenerate Nickname** and **Regenerate Profile** buttons show. A mate with just one of the two (older data) gets a button for the missing one
- The list button under Who's playing says **Generate AI profiles** when nobody on the list has one yet, and Regenerate after that

### Added — tap a mate on Home to see their picks
- On Home, tapping any mate opens their top 10 (in order, with where each landed), their winner tip, their AI nickname and their AI music taste write-up. It works on the live leaderboard, the podium names on the live stage, the pre-countdown Who's in list and Predictions Submitted
- The winner tip sits at the bottom under **Tipped to win**, laid out like the top 10 (crown, album art, title, artist, AUS, where it landed and any bonus)
- It used to open only for mates who already had an AI profile; now it opens for everyone, saying when there's no write-up yet. Works with the keyboard too (Enter, Escape to close)
- TV mode is unchanged

### Changed — party menu: All members ticks every party
- In the party menu (Home, Leaderboard, TV mode), **All members** now shows every party ticked. Untick one to show just the rest, and ticking every party again switches back to All members (with two or more parties)
- The Done button now always shows at the bottom of the menu

### Added — restricted join links (e.g. one to share on Facebook)
- Each join link in Settings → Players now has **Mates they can add** (none to 10, besides themselves), **Most people who can join** (empty = no limit) and **Keep them in this party**
- A link set to none + keep in party is safe to post publicly: people who join pick only for themselves, land in the link's party and can't join, leave or make other parties. Once the join limit is reached the link says it's full
- Mates & Picks hides what they can't use: no add-a-mate box for a just-for-you login, no "Add to" party choice and no Parties panel for someone kept in their party
- Each link card shows its limits and how many have joined ("12 of 50 joined"); each player login shows the link they used and its limits
- The database enforces it (`player_access` table, `guard_player_mates` uses each player's own limit, restrictive party rules). Changing a link's mates or party rule applies to everyone who already joined with it; removing the link doesn't free them. The Admin and Host can still move their mates into other parties. Players who joined before keep the usual rules. Undo with `supabase-remove-restricted-links.sql`

### Added — show several parties at once on Home and TV
- The party menu on Home, the Leaderboard and TV mode now has **checkboxes**: tick one or more parties to see everyone in any of them together (leaderboard, podium, quips, picker names, stats). A mate in two ticked parties counts once. **All members** clears the ticks
- The button reads "Family + Work", or "3 parties" for three or more. TV mode's corner shows the party names
- Links, Cast and the old-TV page (`/tv`) take several parties as `?group=family,work`
- With several parties ticked, Mates & Picks' Who's playing starts on All parties and a new mate goes into no party
- On the live Home, the party menu now opens under the button instead of running off the left edge

### Added — reminder to vote on triple j too
- Mates & Picks has a short "Don't forget" note under the intro with a link to triple j's Hottest 100 voting site (hottest100.abc.net.au), saying when voting closes. It disappears once triple j's voting closes (Fri 15 Jan 2027, 2:00 PM AWST; `TRIPLEJ_VOTING_CLOSES_AT` in `src/utils/songsRelease.ts`, update each season)

### Changed — players can add 10 mates plus themselves
- A player login can now add **up to 10 mates besides themselves** (it was 10 in total, counting their own mate). Mates & Picks, the Player guide and the README say so, and **Add yourself** always works, even with 10 mates already added
- Needs the updated `supabase-harden-player-writes.sql` run again

### Fixed — pre-launch stress test
- **New players see themselves straight away.** After joining from a link, Mates & Picks fetches the new login's own mate instead of waiting for a live update. If the live connection was slow or down, the player was told "You're not on the list yet" and offered **Add yourself**, which then failed
- **A mate added after the countdown starts can't bring a winner tip.** The database stopped tip changes once the countdown started, but a brand-new mate could be added with the #1 already tipped, for the +50. Needs `supabase-harden-player-writes.sql`
- **Quips no longer call the winner early.** From #10 down to #2 the podium quip said things like "Stop the count, it's done!" and "And that's a wrap!" with songs (and the tip bonus) still to come. They now say it's close, and #1 still crowns the champion
- **The quip's "loser" is someone who actually played**, not a mate with no picks
- **Logged-in players are "you" on Home by default**: Your standing and highlights use their own mate until they pick another in "Which mate are you?"
- Mate and party names are capped at 40 characters in the app (60 in the database), so a long paste can't stretch the leaderboard
- Settings → Data says Mates, not Members
- Setup: `supabase-add-quip-column.sql` is now part of the README's run order (Countdown entry needs it) and is safe to run twice; two helper functions get a fixed search_path (Supabase security advisor)

### Checked — pre-launch stress test (3 Dec 2026)
- A local copy of the database was built from the repo's SQL files in the README order (all ran cleanly) and 46 permission checks were run against it as a visitor, two players, the Host and the Admin: who can change mates, picks, tips, parties, songs, results, settings, roles, join codes and alert subscriptions, the 10-pick and 10-mate limits, the pick lock and the Hottest 200 lock. All pass after the fix above
- Every screen loads without errors or sideways scrolling for each role on a phone and on desktop; the join link, a wrong code, wrong password, picks + tip, view-only mates, making a party and entering/removing results were run end to end
- The countdown was simulated at 1, 10, 50, 97, 98, 99 and 100 songs and through the Hottest 200: Home, Leaderboard, TV mode (1920×1080 and 1280×720, no scrolling) and the old-TV page all render

### Changed — docs brought up to date for launch
- README rewritten for the current app: player logins and join links, parties, roles table with players, the order to run the SQL files, all four edge functions, and what to do each season
- FAMILY_GUIDE.md is now a **Player guide** for friends and family: joining from a link, making picks, adding mates, parties, countdown day, alerts and scoring
- QUICKSTART and SUPABASE_SETUP follow the login + row-level security setup instead of the old open database. PROJECT_NOTES (localStorage era) now points to CLAUDE.md, and DATABASE_MIGRATION is marked historical
- supabase/functions/README.md lists every function and how to deploy it

### Changed — the 20/10 stays a surprise
- Before the countdown everything says the tip is worth +50 for #1, as before. The 20 for #2 and 10 for #3 is announced as a "consolation prize" when it happens: the callout under the song, the crown badges, Tipped to Win and the Leaderboard rules only mention it once #3 is in

### Changed — the winner pick pays out for the top three
- The song a mate tips to win now earns **50 points at #1, 20 at #2 and 10 at #3** (it was a flat 50 for #1 only). The bonus lands as each of the last three songs is revealed
- Leaderboards, Home, TV mode, the old-TV page (`/tv`), the breakdown table and Archive all use the new tiers. Crown badges show "#2 +20" / "#3 +10", Tipped to Win lists tips that placed, and the callout under the current song says whose tip landed at #3 and #2 as well as who called the #1
- Mates & Picks, the Home "how it works" text and the Leaderboard rules spell out the tiers. The last song alert says "Tips that landed: …"
- No SQL. The `send-push` function needs redeploying for the new alert line

### Changed — join links get names and a tidier layout
- Each join link is a card: its name, the party as a tag, the code, the link with a Copy button, and a pencil to edit. **+ New link** opens the same form as editing: Name (just for you), Code (goes in the link) and the party new players start in
- Names need `supabase-add-join-link-labels.sql` and the `players` function redeployed; until then the Name box stays hidden and cards show the party name

### Changed — edit a join link
- Each join link has an edit (pencil) button: change its code (the old link stops working, logins already made keep working), change its party, or remove it

### Added — Parties in Settings
- Settings has a **Parties** tab (Admin and Host) with the same party editor as Mates & Picks, so you can make a party and give a join link to it without leaving Settings. Settings → Players → Join links has a "Manage parties" link to it

### Added — several join links, each with a party
- Settings → Players now has **Join links**: add as many as you like, each with its own code and a party that new players start in (they can still join or leave parties after). Copy or remove each link on its own; removing one stops new people joining with it, logins already made keep working
- Someone who joins with a party's link lands on Mates & Picks with that party already showing
- Needs `supabase-add-join-links.sql` (keeps the current code as a link with no party) and the `players` function redeployed. Until the SQL is run there's still one link with no party; `supabase-remove-join-links.sql` is the undo

### Fixed — join links with an old code
- If a join link's code has been changed since it was sent, the Join screen now shows the code box (empty) with "The code in your link doesn't work any more" so people can type the new one, instead of an error they couldn't get past
- Settings → Players hides the join link while a new code is typed but not saved, so the link you copy always has the code that works

### Changed — your own mate says when they're not in the party you're looking at
- When the Who's playing dropdown is on a party you're not in, your row still shows (dashed outline) with "You're not in Work" underneath, and a **Join** button when that party is open to you

### Fixed — players who aren't on the list are asked to add themselves
- A player login whose own mate isn't on the list (never added, or taken out) no longer sees "Pick your 10 songs" with step 1 ticked after adding someone else. The intro, step tracker and Who's playing hint say to add yourself first, and the **Add yourself** button stays at the top
- Picking for another mate shows "These are Jess's picks, not yours. You're not on the list yet." with an **Add yourself** button, and the "all set" box offers **Add yourself** first
- Typing your own name (or username) in the name box adds you as yourself, linked to your login
- Your own mate always shows in the list, whatever party is picked in the dropdown. Opening a mate the dropdown is hiding (from **Pick for …**, or a new mate added outside that party) switches it back to **All parties**, so the mate you're picking for is always in the list

### Changed — the phone menu closes when you tap outside it
- Below 1024px, tapping or clicking anywhere outside the open menu (or pressing Escape) now closes it, instead of leaving it open until you hit the menu button again

### Changed — tip the winner before the "all set" list, and new mates join your party
- When a mate's 10th song goes in and they haven't tipped a winner, the picks card turns gold and asks for the #1 ("Top 10 done! Now tip the #1", +50 if it wins) with every crown highlighted, instead of jumping straight to the finished list. Tipping one (or **Skip for now**) then shows the finished list with the "all set" box. A full top 10 still waiting on a tip opens on the songs
- The "all set" box only points at mates this login can pick for. When there's none left, **Add another mate** becomes the main button and jumps to the name box, ready to type. It no longer shows on someone else's mate
- **Add to [party]** under the name box puts a new mate straight into a party. It starts on the party shown in Who's playing (which starts on Home's party), so they show up in the list you're looking at. Players only see parties they can join (theirs, or ones that aren't closed)

### Changed — tidier Mates & Picks on phones
- **Who's playing** gets an **All parties** dropdown once any party exists, and the list scrolls in its own box (up to about 26rem, or 60% of a phone screen) instead of stretching the page. Picking a party shows only its mates, with "Everyone else (3 of 12)" counts. It starts on the party you picked on Home, if any (choosing another here doesn't change Home)
- A mate's picks are now one card instead of three. On phones, a switch at the top flips between **Find songs** and **Sam's picks 3/10** (the count pops as you add), so you no longer scroll past the whole song list to see the top 10, or past ten empty slots to get back
- The switch uses the mate's first name ("Abby's picks") and cuts a long one short with "…". Before, a long name like Abby Butler pushed the page wider than the phone screen
- The picks side shows one "7 to go · Find songs" row instead of the empty slots, and opens by itself when the 10th song goes in, with the "all set" box. A mate who already has 10 opens on their picks
- The tip is one short line, and the floating "3 of 10 picked · See picks" bar is gone
- Desktop keeps the song finder and the dark Top 10 side by side, now inside the same card
- **Everyone's Picks is gone**: it listed the same mates as Who's playing. Admin and Host already see every mate there. Players see their own mates, then an **Everyone else** list underneath; tap a name to see that mate's picks
- Someone else's mate opens on just their picks (no song finder, no × or crown buttons, no "Saved"), with the "you can look but not change" note

### Added — add a missing song from Mates & Picks
- **Fixed**: typing in the popup no longer jumps back to the first box. Any live update on the page used to pull the cursor back, so you couldn't pick an artist
- **Artist comes first** now. Pick a known artist and their songs already in the list show underneath, and the Australian artist tick copies theirs
- Under Find songs, **Can't find a song? Add it** opens a popup: song title, artist (suggests artists already in the list) and an Australian artist tick. If a search found nothing, the popup starts with what you typed
- **No double entries**: as you type, songs that look the same show up underneath ("Is it one of these?"), ignoring case, accents, punctuation and "feat." bits, with a **Pick this** button. If it's the same song, the Add button is switched off. The database checks again and hands back the song that's there instead of adding a copy
- Once added, a green **Song added** box confirms it, and the song goes straight into the mate's top 10 if there's room. "Add another" or "Done" from there
- Anyone signed in can add songs one at a time this way: Admin, Host and players (players until the countdown starts, like their picks). Bulk import and removing songs stay Admin only in Settings. Each added song records which login added it (`songs.added_by`)

### Added — search Current Songs
- Settings → Songs → Current Songs has a search bar. Type part of a song title or artist (or both, like "lorde royals") to narrow the list, with a "Showing 12 of 1,017" count. Case and accents don't matter, so "beyonce" finds Beyoncé
- Each song in that list has an **×** button to remove it, in place of the "Remove" text

### Changed — Countdown song list
- On the Countdown page the songs still to add now sit in their own scrolling box on every screen size, so you can scroll the whole catalogue on a phone without searching first (before, phones showed only the first 8)
- Songs are added with a **+ button** on the right of each row, like the Mates & Picks song finder. Tapping the row itself does nothing, so scrolling can't drop a song into the countdown by accident. The + shows the spot it will fill when you hover it, and greys out once the countdown is full

### Added — mate avatars
- On the leaderboards (Home, Leaderboard page, Archive) the avatar and rank share one circle: the face sits faded behind the rank number, washed gold, silver or bronze for the top three and blue for everyone else
- Every mate now has an avatar on Home, the leaderboards, TV mode (podium, standings and the pre-countdown list), Latest Entries' picker chips, "Who's in", Mates & Picks and the Archive
- **Fallback avatar** for every mate without a picture: their initials on a circle of water in one of eight 2026 sea colours, with bubbles and a Riso-style offset print. It's worked out from the name, so it looks the same on every device
- **Upload a photo** (Manage mate → Picture): drag and zoom to frame it in a circle. The app shrinks it to a 256px square (about 10-30 KB) before uploading, which also drops hidden details like the photo's location
- **Make a cartoon**: seven DiceBear styles (Adventurer, Sketch, Doodle, Big smile, Emoji, Robot, Thumbs), six to choose from and a Shuffle button. Drawn in the browser with nothing sent to an outside site; it's saved as a small picture just like a photo. The artists are credited under the maker
- Players can change pictures only for the mates their login owns. Admin and Host can change or **remove** any mate's picture (it shows on TV mode). The database enforces this: `supabase-add-avatars.sql` adds `family_members.avatar_path`, a public `avatars` storage bucket (images only, 200 KB a file) and write rules that check who owns the mate
- Deleting a mate or replacing a picture deletes the old file. Archives keep their mates' pictures

### Fixed — podium with tied scores
- A tie no longer leaves a podium step empty. Before, a tie for 1st (ranks 1, 1, 3) left the 2nd step blank. Now the three steps always hold the top three mates, each showing their shared rank: a tie for 1st is two gold steps marked 1 next to a bronze step marked 3, a tie for 2nd is two silver steps, and a three-way tie is three gold steps
- Mates tied with someone on another step show "Tied" under their name; anyone tied with the 3rd mate shares the 3rd step. At the final, a tie for 1st reads "Joint champion" on each step
- Applies to TV mode, the live stage on Home, and the old-TV page at fairest100.au/tv. The unused old `Podium` component (same bug) is removed

### Added — players join existing parties
- On Mates & Picks, a signed-in player sees a **Join** button on every party they didn't make. It opens a row of their own mates (themselves first): tap one to put them in the party, tap again to take them out. Once any of theirs are in, the button reads "Joined ✓"
- Players still can't move anyone else's mates, or rename or delete someone else's party. The database enforces it: `supabase-add-party-joining.sql` lets a player add or remove only the mates their login owns, in any party
- **Closed parties**: tick "Closed party" when making or editing one, and nobody else can join it. Only whoever made it and the Admin (and Host) can add mates. It shows a padlock, and players can still take their own mates out of it
- Admin and Host always see Parties on Mates & Picks, so they can set parties up empty before anyone has joined. Players still see Parties once there are 3 or more mates, and a party a player makes needs at least 3 mates in it
- Saving an edited party now changes only the mates you ticked or unticked, so someone who joined while you were editing isn't knocked out

### Changed — see-through header on Home
- On Home the header no longer has its own water background: the logo (and the menu bar when signed in on a computer) sits straight over the album-art wall or the live stage, so the art runs to the top of the screen and the page has more room
- Once you scroll past the header, the menu bar turns solid and sticks to the top so it stays readable. On phones the dropdown menu keeps its solid colour, and the alerts and menu buttons are white on faint glass
- Other pages keep the normal header

### Changed — Home redesign, in TV mode's style
- Before the countdown, every album cover in the song list (845 covers from 556 artists) drifts behind the timer as a tilted wall, darkest in the middle so the timer reads. The covers are pre-shrunk into 10 small strips (1.2MB in all; phones load 4), not ~1,000 full-size covers. Rebuild them each season with `scripts/build-art-wall.py`
- The pre-countdown timer is big type straight on the wall like TV mode, with no cards, and seconds now show on phones too. The line under the title says how many songs and artists are in the list
- Signed-in Home before the countdown also shows Crowd Favourites and Tipped to Win under How it works (visitors still see only the timer and Join / Log in)
- During the countdown the top of Home is a live stage like TV mode: the song playing now over its album art (fading softly into the page on phones) with a huge position number, who picked it ("You" for your mate), the commentator line, the podium with the podium quip (from tablet size up), and the climb to #1 bars. The water deepens towards #1
- New "countdown in numbers" under the climb: Aussie songs so far, picks landed, the leader's margin, the best call so far (highest song anyone picked) and the most-wanted song still to come
- Below the stage: the full leaderboard beside the latest songs, Tipped to Win and Crowd Favourites, which now show where each song landed (or "to come")

### Changed — TV mode redesign
- The song playing now is the star: its album art fills the left of the screen, bleeding off the edge and fading into the water, with a huge position number, the title and artist over it. No square card
- A big "climb to #1" runs along the bottom: one bar per song, rising towards #1, lit in each song's heat colour as it's played, with "60 played · 40 to go" in large type
- New podium (2 · 1 · 3) at the top of the standings, with everyone else in tight columns below it. The leaderboard no longer repeats the top three, and the champion gets a crown at the end
- No headings, frames or boxes: type and art sit straight on the background. The Fairest 100 logo sits in the top corner like a TV channel's logo
- The last three songs before this one show as small round art discs
- Pre-countdown: big timer numbers with no cards, and "12 mates in" as a list of names
- Still fits one screen inside the overscan margin at 1920×1080, 1366×768 and 1280×720, and it's lighter than before (no blur effects). The Cast receiver shows the same thing
- fairest100.au/tv (the old-TV page) follows the same layout: album art, big number, podium and the climb bars, still plain ES5
- The heat colours run hotter: cyan for the Hottest 200, purple at #100, then pink, red and a fiery orange through the top 10 (they used to stop at pink). The colours change everywhere the heat shows: TV mode, Home and the old-TV page
- In TV mode the album art is darker so the text over it reads better. Mates' scores, who picked the song and the songs-played count all take the heat colour of the song playing now
- The water gets deeper as the countdown heats up: the blue background darkens bit by bit towards #1, so the hot colours glow more against it (the old-TV page does the same)

### Changed — keep the Chromecast awake (to try)
- When TV mode is cast with the Cast button, the Chromecast now plays a silent, invisible 10-minute clip on repeat behind it, so Google TV sees something "playing" and shouldn't put its screensaver up. Not yet tried on a real Chromecast. If the screensaver still comes on, set Settings → System → Ambient mode → When to start → Never on the Chromecast
- The phone that started casting may show "Fairest 100 TV" as playing. Pressing stop there just starts the clip again

### Changed — TV bubbles build up to #1
- The bubbles in TV mode now come more often and rise faster as the countdown gets closer to #1: a few early on, more from #50, and lots through the top 10
- They replace the glowing "embers" that used to rise in the top 10 and at #1 (they looked like bubbles in the underwater theme). At #1 it's now confetti only

### Added — bubbles in TV mode
- Every few seconds a bubble drifts up the TV screen, like the ones on the loading screen. They show on the pre-countdown timer and all through the countdown, and stop once the #1 confetti starts falling
- Only a couple are on screen at once, and they only move (no blur), so older TV browsers keep up. Turned off when the device asks for reduced motion. fairest100.au/tv (the old-TV page) stays as it is

### Fixed — TV mode fits on a real TV
- TV mode now fits on one screen with nothing to scroll: the song card, Current Standings and the leaderboard all stay in view at 1920×1080, 1366×768 and 1280×720 (it used to run off the bottom on a TV)
- Everything sits inside a safe margin, so TVs that crop the edges of the picture (overscan) don't cut anything off
- Sizes follow the screen, so a 720p TV browser looks the same as a 1080p one, just smaller. If a column would still run off the bottom (a #1 song, the winner callout and two quips at once), it shrinks a little to fit
- More than 8 mates go three across in the leaderboard; songs that don't fit in the list fade out instead of being cut in half; long quips stop at four lines
- fairest100.au/tv (the old-TV page) has the same safe margin and drops older songs or shrinks the leaderboard rows until it fits
- Phones are unchanged

### Fixed — no more 1,000-row limit
- Supabase's API hands back at most 1,000 rows per request and quietly drops the rest. Songs (997 now), picks (past about 100 mates), mates, AI profiles, party members, push subscriptions and player logins are now read in pages of 1,000, so nothing goes missing from scores, Home, TV mode, fairest100.au/tv or song alerts
- **Redeploy** `send-push` and `players` (`supabase functions deploy send-push` and `supabase functions deploy players --no-verify-jwt`) so the alerts and Settings → Players read every row too

### Changed — Hottest 200 locked until the Hottest 100 is done
- The Hottest 200 is hidden everywhere (Home, Leaderboard, TV mode, fairest100.au/tv, alerts, scores) until all 100 Hottest 100 songs are in
- On the Countdown page the Hottest 200 tab shows a lock and "N to go" until then, and triple j auto-fill won't touch the Hottest 200 early
- `supabase-lock-hottest-200.sql` makes the database refuse Hottest 200 results before the Hottest 100 is complete, and keeps each list to its own positions (1-100, 101-200). **Run it in the Supabase SQL Editor**

### Changed — sort and add buttons in Find songs (#107)
- **Find songs** on Mates & Picks has a Sort switch: **Artist** (A–Z, as before), **Song** (title A–Z) or **Most picked** (songs the most mates have in their top 10 first, with a pick count on each). The choice is remembered on the device
- Songs are added with a **+** button next to the crown, which turns into a green tick (tap it to take the song out). Tapping the rest of the row does nothing now, so scrolling through the list can't add songs by accident

### Added — regenerate AI profiles for your mates list (#106)
- **Regenerate AI profiles** under Who's playing makes a new nickname and profile for every mate on your list with picks (a player's own mates; everyone's for Admin and Host). Mates made in the last 24 hours are skipped, and the button is off when they all are
- Only the Admin can clear the 24-hour wait. The database now refuses a cooldown wound back by anyone else, and the profile function checks the wait before it spends any credit. Run `supabase-add-cooldown-guard.sql` to turn on the database side

### Fixed — AI nicknames and profiles
- Generating a nickname or profile failed because the old Claude 3 Haiku model was retired. The function now uses Claude Haiku 5.5 (#104)
- It still failed after the switch: the new model's reply can start with a thinking block, so the function now reads the text part of the reply and allows a longer answer (#105, redeployed 1 Dec 2026)

### Added — player logins (#103)
- Everyone can have their own login: **Join** on Home (or a join link, `/?join=CODE`) asks for the group's join code, a name, a username and a password. No email is asked for or kept
- A player looks after themselves and the mates they add (up to 10): add, rename, delete, picks and winner pick. They can't change anyone else's. Picks lock for players when the countdown starts
- Players can make parties with anyone's mates in them, and change or delete only the ones they made
- The database enforces all of this (ownership columns, guards and per-player rules); Admin and Host keep every right they had, and everyone can still see everything without logging in
- **Settings → Players** (Admin): set the join code and copy the link, see every login and its mates, reset a password (a temporary one is shown once), delete a login, and move a mate to another login. Players change their own password on Mates & Picks
- AI nicknames and profiles: players can generate them for their own mates only

### Added — album art and preview clips (#101)
- The 2026 catalogue (997 songs) comes from triple j's voting site, with album art and proper spelling
- A play button on the artwork plays triple j's 30-second sample on Mates & Picks, profiles and Most Picked. Only one clip plays at a time, and tapping it never picks the song

### Changed — before the countdown (#100)
- Home always shows the countdown timer until the countdown starts. Visitors see the timer and a way in; signed-in users get "Add you and your mates", How it works and Who's in
- Mates & Picks is a guided flow: a three-step tracker, "Who's playing?", ten numbered slots with progress, a sticky count bar on phones, and an "all set" box pointing at the next mate

### Added — loading splash (#99, #102)
- A water-gradient splash with a ring and bubbles covers the first load until the login, the first data, the countdown date and the heading font are in (6 second cap), so the logged-out page never flashes up first

## 2026-11-30

### Action needed before the countdown (done, kept for reference)
- **Run the SQL scripts** in the Supabase SQL Editor, if not done yet (new projects get most of these from `supabase-schema.sql`):
  - `supabase-add-app-settings.sql`: shares the countdown date (and uploaded app icon) with every visitor
  - `supabase-add-groups.sql`: turns on Parties (hidden until then)
  - `supabase-add-winner-pick.sql`: turns on the pick-the-winner bonus (hidden until then)
  - `supabase-add-song-unique-index.sql`: blocks duplicate songs at the database
  - `supabase-clear-empty-groups.sql`: one-off, removes empty parties left from the 2025 reset
  - `supabase-add-roles.sql` then `supabase-lock-writes.sql`: Admin and Host logins (see below). `supabase-unlock-writes.sql` is the emergency undo
- **Redeploy the AI profile function** (`supabase functions deploy generate-profile`) so only a signed-in Admin or Host can spend API credit
- **Delete the old `VITE_AUTH_USERNAME` / `VITE_AUTH_PASSWORD` secrets** from GitHub; the app no longer reads them
- **Set the countdown date** in Settings → Event once Triple J announces it ("Use default" picks the fourth Saturday of January)
- **Update `SONGS_RELEASE_AT`** in `src/utils/songsRelease.ts` each season (the Admin/Host "Songs added in …" line)
- Optional: set `VITE_STREAM_URL` to show the "Listen live" button, and `VITE_CAST_APP_ID` (or `brand.castAppId`) for the Cast button

### Changed — 2026 underwater brand (#96)
- New Fairest 100 logo, light water header with the seaweed artwork on the right (desktop), and a pale water-to-periwinkle page gradient, taking its mood from this year's Hottest 100 page
- Colours: logo blue, coral pink and bubble violet gradients, a deep-navy menu bar, footer and headings, and pink uppercase call-to-action buttons (TV Mode, Log in, the active menu tab). Greys are tinted navy. Third place is bronze (amber) again
- Archivo for headings, condensed for big numbers (countdown tiles, positions, scores)
- Home goes dark while the timer is the only thing showing: a deep-water background, white text, light number cards and faint seaweed in the corner. During the countdown the tracker section (title, progress bar, TV Mode) stays dark and the cards below stay light
- TV mode uses the deep-water background with faint seaweed; the lite `/tv` page and the Cast receiver use the new colours
- New app icon: the logo's "100" with the seaweed behind it (tab, iPhone, Android and installed app)
- All artwork is WebP (dark background 31KB, light background 11KB). Brand colours, including the new `highlight` and `ink`, live in `src/config/brand.ts`; the theme is `src/styles/_theme.scss`

### Added — who picked it (#94, #95)
- "Which mate are you?" on Home (shared with the alerts sheet, this device only), then a "You're 3rd · 140 pts" chip that jumps to your row. Your row and picks are highlighted
- Name chips for every picker on Latest Entries (Home and TV), "Picked by …" on the now-playing card and on the Countdown page's song list and results, with a burst when a picked song lands
- Rank arrows (▲2 / ▼1) on each leaderboard row for the latest song, worked out from the results so every device agrees
- **Share top 10** in a mate's profile draws a picture of their picks, where each landed and their score, and opens the share sheet (or downloads it on a computer)

### Added — alerts with the app closed (#94, #95)
- Turning alerts on also subscribes the phone to web push. After each countdown change the `send-push` function sends the same alerts as the app (start, every 10 songs, your pick), each once, and drops dead subscriptions. In-app alerts stand down while push is on
- The function makes and keeps its own keys, so there are no secrets to set. `VITE_PUSH=off` turns push off. Already live on Supabase

### Added — triple j auto-fill (#91)
- **Auto-fill from triple j** on the Countdown page: when switched on, it checks triple j's live countdown every minute and adds the songs it can match. **Check now** is a dry run
- Songs it can't match, close calls and positions already holding a different song are listed for a person; nothing is overwritten, and two browsers can't add duplicates
- Runs through the `triplej-countdown` edge function (Admin/Host only, deployed 27 Nov 2026). `?triplejYear=25` tests against last year

### Added — songs countdown for Admin and Host (#92)
- A text line, "Songs added in 1d 4h 12m", under the Home timer and at the top of Mates & Picks, until the song list goes in (1 Dec 2026, 8:00 AM AWST). Visitors never see it

### Changed — one menu, phone polish and speed (#93, #94)
- The mobile dropdown and the desktop bar are now one list, so labels always match ("Mates & Picks", "Log out (Admin)"). The dropdown is used below 1024px
- Phones: no podium until the final one, tighter sections, shorter labels ("5 of 10 picks in", "pts"); TV mode stacks into one column below 1024px; bigger buttons on Mates & Picks and the Countdown page, with "Next up: #44" and an Undo bar
- Faster: artwork as WebP, every screen except Home loads when first opened, and an archive year's data loads only on the Archive page

### Added — Admin and Host logins
- Real Supabase Auth logins (email + password, sign-ups off, users created in the Supabase dashboard) replace the old shared username/password that was baked into the site's JavaScript
- The login box takes a username: `host` becomes `host@fairest100.au` (`LOGIN_EMAIL_DOMAIN` in `src/context/AuthContext.tsx`); a full email works too
- Two roles in a new `user_roles` table: **Admin** can do everything; **Host** (one shared login) can manage mates, picks and parties, enter countdown results, run AI nicknames/profiles, view the leaderboard and archive, and change the countdown date in Settings → Event
- Row-level security now enforces this in the database: anyone can read (Home, TV mode, /tv), but writes need a signed-in role. Songs, archives and other settings are Admin only
- The `generate-profile` edge function checks the caller's role, so visitors can't spend API credit
- The old `hottest100_auth` flag and cookie are cleared on load; Supabase keeps and refreshes the session

### Changed — menu, Log in and Settings
- The mobile menu button now shows for everyone: visitors get Home, TV Mode and Log in; Admin and Host also get their pages, Settings and Log out. The desktop menu bar has Settings and Log out too
- Desktop visitors have no menu, so the footer keeps a Log in link for them; the hero's Log in button stays
- Countdown and Leaderboard are always in the Admin's menu. For the Host they stay hidden until the countdown starts (date reached or first result). `#countdown` / `#leaderboard` still open, Settings → Event links to them, and a notice explains it's a test run (Admin) or why it's not in the menu yet (Host)
- Navbar tidy: Archive is styled like the other links and sits next to a white TV Mode tab on the right

### Added — pick the winner
- Each mate can pick one song from the catalogue to finish #1. If it does, they get a flat **+50 points**, with or without the Hottest 200, and whether or not the song is in their top 10
- Picks lock with the votes when the countdown starts (or the first result is entered), are visible to everyone, and tied scores share a position
- Hidden until `supabase-add-winner-pick.sql` has been run

### Added — TV mode on a TV
- **Cast** button in TV mode (Chrome/Edge) sends the leaderboard to a Chromecast or Google TV through a custom receiver (`public/cast-receiver.html`), including the selected party. Only shown when a Cast app ID is set
- **Full screen** and **Show on your TV** buttons, with a guide for Cast, AirPlay mirroring, HDMI and smart-TV browsers. The buttons fade when idle, and TV mode keeps the screen awake
- **fairest100.au/tv** for old smart-TV browsers: modern browsers jump to the normal TV mode, old ones get a simple leaderboard that refreshes every 15 seconds (`?lite` / `?full` force a view; `?group=` works)
- TV mode shows "Predictions Submitted" only once there are songs, and lists only mates who have picked something

### Added — installable app
- The site can be installed to a phone's home screen and opens full screen like an app (iPhone: Share → Add to Home Screen; Android/desktop Chrome: Install). No app stores involved
- A dismissible bar on Home explains how to install (with the browser's own Install button where it has one); the footer keeps an "Install the app" link. On Android, until Chrome is ready to offer its Install button, the bar shows the browser-menu steps instead
- A service worker (`pwa/service-worker.js`, written to `/sw.js` by the build) keeps the app shell cached so it opens on bad signal; scores, Supabase data and the /tv page always come from the network

### Added — app icon
- Admins can upload an app icon in Settings → Style. It's resized to a 256px square and used as the browser tab icon and iPhone home-screen icon for everyone. Android and desktop installs keep the built-in icon

### Changed — song alerts
- Three kinds of alert: a round-up every 10 songs (Hottest 100 and 200), "your pick is in" when one of your mate's songs is played, and one when the countdown starts
- Alerts are now for **phones and tablets only**. A bell next to the menu button (crossed out when off) opens a panel from the bottom of the screen with the on/off switch, "Which mate are you?" (for pick alerts) and a note that alerts are for this device only
- The Home alerts bar and footer toggle are gone; desktops no longer send alerts
- Alerts go through the service worker, which Android Chrome and iPhone home-screen apps require. Since the web push update below, they also arrive with the app fully closed

### Added — Parties (member groups)
- Parties (e.g. The Fair Family, Work, Friends) are managed on the **Mates & Picks** page (formerly Votes), below the list of mates. The panel appears once there are more than two mates (or a party already exists). A mate can be in several parties
- Everyone can switch the home page, leaderboard and detailed breakdown between "All members" and a party; podium, quips, awards, Crowd Favourites and score bumps follow the party (scores don't change)
- The home page shows the selected party's name above the title as a small menu for switching
- The choice is remembered and kept in the link (`?group=the-fair-family`), so TV screens can be pointed at a party (`/?group=work#tv`); each party has "Copy link" / "Copy TV link"
- Parties belong to the season: Archive & Reset saves them into the archive and clears them with the mates. The Archive page can filter a year by its parties. Empty parties are hidden
- Code, tables and the `?group=` link keep the name "group"

### Changed — look and home page
- Emojis are replaced across the app by a custom set of Riso-style line icons (`src/components/icons`); award definitions use icon names. Party emojis stay as chosen
- Before the countdown, the home page centres a larger countdown timer that fills the first screen, with a Log in button for visitors. The old "Get started" empty state is gone
- Home hides "Predictions Submitted" until someone has voted, and shows the "G'day Legends" welcome only once there are songs, with a "Cast your votes" button
- Fixed white gaps under the countdown hero and above the footer

### Changed — archive
- "Archive & Reset for Next Year" (Settings → Data) now appears once the Hottest 100 is complete; the Hottest 200 no longer has to be finished and is archived as it stands

### Added — branding, TV mode and motion
- Brand layer: `src/config/brand.ts` + `src/assets/brand/` hold the event name, year, logo, mascot/badge, backgrounds, favicon and colours
  - Colours become CSS variables at runtime and Tailwind `primary-*` / `secondary-*` / `tertiary-*` scales (all hardcoded orange/pink classes migrated)
  - Hotness cold/hot endpoints are configurable too
- TV mode escalates through the broadcast, built on `--hotness`:
  - `--tv-intensity` (0→1 per broadcast) and `data-tv-stage` (build → heat → fever → finale) on `<body>`
  - Ambient glow that brightens and speeds up, a reveal flash on every new song, heartbeat glow on the featured song from #50, embers from #10, confetti at #1 / #101
- TV rehearsal mode: open `/?rehearsal#tv` to scrub or auto-play a simulated countdown with the real song list
- Song arrival animations: featured song card "reveal", new entries slide in with an accent glow, leaderboard rows bump with a floating "+N"
- All motion lives in `src/styles/_motion.scss` and is disabled under `prefers-reduced-motion`

### Changed — shared countdown date
- The countdown date set in Settings is now stored in Supabase (`app_settings` table) and synced live, so every visitor sees the same timer and votes lock for everyone at start time
- Falls back to this-browser-only (previous behaviour) until the table exists; Settings says which happened

### Changed — polish
- Home: removed the duplicated progress bar from the latest-entries card (the hero already shows it), fixed "Full Leaderboard" breaking onto two lines, smaller podium heading, lighter and consistent card borders
- Merged latest `main` (hotness styling, CurrentSongCard, Settings-based countdown date); the hardcoded countdown date was removed in favour of the Settings one

### Removed — Dashboard page
- Logging in now lands on Home instead of the old Dashboard. The Dashboard left the menus in January but its page and the login redirect were still there; the page is now gone and old `#dashboard` links open Home

### Added
- Single config for the countdown year and stream URL (now part of `src/config/brand.ts`)
- Duplicate song prevention
  - Client-side: JSON/CSV import and manual entry skip songs already in the library *and* repeats within the same import, with a skipped count
  - Database: case/whitespace-insensitive unique index on artist + title
- Vote locking: votes lock automatically when the broadcast starts or the first result is entered, with an "Unlock for corrections" override on the Votes page
- "Crowd Favourites" widget on the home page: most-picked songs and who picked them
- "Listen live" audio player in the home page hero (only shown when `VITE_STREAM_URL` is set)
- "Song alerts": opt-in browser notifications when a new result is revealed while the tab is in the background
- Playlist export (Settings → Data): copy results as text or download CSV, ordered #1 first, for playlist import tools
- Undo button in Countdown Entry (last add/remove; cleared after Clear All or a drag reorder)
- Search/filter for the countdown results list (shows when >5 results; drag-reorder pauses while filtering)
- Awards for the Hottest 200
  - Existing awards consider both countdowns
  - "So Close": most picks that landed #101-120
  - "Deep Diver": most picks in #101-200
  - "Total Domination": most matches across the full 200
  - Perfect 10 shows the Hottest 100 vs 200 breakdown
  - Awards section now reappears as "Hottest 200 Awards" once the 200 is complete (previously hidden for good once the 200 started)
- Automated tests (Vitest) for scoring and awards: `npm test`

### Changed
- Dynamic year display across all components (no more hardcoded "2025"/"2026")
- Extracted `CountdownProgressWidget` component from PublicHome (removed ~130 duplicated lines)

### Removed
- Unused `SongManager` and `DataManager` components (superseded by Settings)
- Debug `console.log` calls (kept `console.error`)
