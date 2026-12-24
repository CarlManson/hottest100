# CSS & styling

Tailwind CSS v4 classes in the components, plus SCSS files for anything bigger than a few utilities. File by file: [src/styles/README.md](src/styles/README.md).

## Where things live

| Want to change | Go to |
|---|---|
| Brand colours, artwork, event name and year | `src/config/brand.ts` and `src/assets/brand/` ([guide](src/assets/brand/README.md)) |
| Tailwind colour shades and the tinted greys | `src/index.css` |
| Heading font | `$display-font` in `src/styles/_variables.scss`, `@font-face` in `_fonts.scss` |
| One part of the site | Its file in `src/styles/` |
| The old smart-TV page | `tv/index.html` (its own CSS, no Tailwind) |

## Colours

`applyBrand()` in `src/config/brand.ts` sets `--brand-primary`, `--brand-secondary`, `--brand-tertiary`, `--brand-surface`, `--brand-highlight` and `--brand-ink` when the app starts. Don't hard-code brand colours; use:

- **Tailwind:** `bg-primary-500`, `text-primary-600`, `from-secondary-400` and so on (50 to 700, worked out from the brand colours in `src/index.css`), plus `bg-highlight`, `text-ink` and `bg-surface`
- **SCSS:** `var(--brand-primary)`, or `$orange` / `$red` / `$pink` in `_variables.scss`. Those names are left over from the first design and now hold the brand colours

**Heat colours:** during the countdown, `--accent-col-base`, `--accent-col-light` and `--accent-col-dark` run from cold to hot as `--current-song` nears #1 (`_colors.scss`; the ends are `cold`, `hot` and `heatPeak` in `brand.ts`). Use them for anything that should heat up.

Song Explorer has its own gig-poster palette in `_explorer-look.scss`, applied only inside `.app-shell.is-explorer`.

## Type

Headings and big numbers use Protest Strike, served from `src/assets/fonts/`. It has one weight. Add `tabular-nums` only to numbers that tick, because it leaves gaps around a 1.

## Class names

Give each part of a component a descriptive class beside its Tailwind classes, so the SCSS has something to hold on to:

- **Containers:** `hero-banner`, `leaderboard-section`, `picks-board`
- **Parts:** `song-title`, `member-name`, `rank-badge`
- **Groups share a prefix:** `leaderboard-*`, `picks-*`, `explorer-*`
- **States:** `is-` classes, such as `is-view-only` and `is-tip-winner`

## Screen sizes

Tailwind's breakpoints: `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, `2xl` 1536px. `lg` is the big one: the menu turns from a dropdown into a bar, and Mates & Picks goes from tabs to side by side.

**TV mode** fits exactly one screen at 1024px and wider. `html.tv-display` scales the root font size with the screen, so sizes in rem grow with the TV. Test at 1920×1080, 1366×768 and 1280×720. `/?rehearsal#tv` previews it heating up.

## Checking a change

```bash
npm run dev     # reloads as you save
npm run build   # compiles and minifies into dist/assets
```
