# SCSS files

One file per part of the site, all pulled in by `index.scss`, which `src/main.tsx` imports. Vite compiles it in dev and in the build, so there's no checked-in CSS. How the styling fits together is in [CSS_DOCUMENTATION.md](../../CSS_DOCUMENTATION.md).

| File | What it styles |
|---|---|
| `_variables.scss` | Heading font, colours (brand ones point at `--brand-*`), podium sizes, breakpoints |
| `_fonts.scss` | Protest Strike `@font-face` |
| `_colors.scss` | The heat colours (`--accent-col-*`) worked out from `--current-song` |
| `_mixins.scss` | `sine-rotate`, the tilt on the current song in TV mode |
| `_theme.scss` | The underwater theme: page background, headings, call-to-action buttons |
| `_header.scss`, `_menu.scss` | Header and logo; the one menu (dropdown below 1024px, bar above) |
| `_home.scss` | Home: album-art wall, timer, live stage, see-through header |
| `_countdown.scss`, `_banner.scss`, `_messages.scss` | Countdown timer, banner backgrounds, welcome message |
| `_podium.scss`, `_leaderboard.scss`, `_song-cards.scss`, `_commentary.scss` | Podium, ranked songs, current song card, quip speech bubbles ([how to change them](COMMENTARY_CUSTOMIZATION.md)) |
| `_picks.scss` | Home's guide before the countdown, and Mates & Picks |
| `_explorer.scss`, `_explorer-look.scss` | Song Explorer: layout in the first, colours and type in the second |
| `_avatars.scss`, `_you.scss` | Mate avatars; the "You" highlight, rank arrows and picker chips |
| `_tv.scss` | TV mode, plus the pieces it shares with Home's live stage |
| `_motion.scss` | Song arrivals, score bumps, TV mode heating up |
| `_loading.scss` | First-load splash (keep in step with `index.html`) |
| `_utilities.scss` | Small shared helpers and mixins |

## Adding a file

1. Create `_name.scss`, with `@use 'variables' as *;` at the top if it needs the variables
2. Add `@use 'name';` to `index.scss`. Order matters: later files win ties
