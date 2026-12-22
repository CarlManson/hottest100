# Event brand assets

Everything event-specific lives here and in `src/config/brand.ts`.

| File | Used for | Notes |
|------|----------|-------|
| `logo.webp` | Header, TV mode | Transparent WebP (or PNG/SVG), wide format |
| `mascot.webp` | Seaweed growing up from the bottom corners of the home hero and TV mode | Transparent, artwork sitting on its bottom edge. Set `images.mascot` to `null` to hide |
| `background.webp` | Header, home hero and login backgrounds | ~1600px wide, busy textures are fine (it's darkened) |
| `background-tv.webp` | Spare TV backdrop (TV mode now uses the dark one) | Pre-blurred works best |
| `background-dark.webp` | Deep-water backdrop for the dark sections: Home while the timer shows, the tracker during the countdown, and TV mode | Dark enough for white text |
| `app-icon.png` | Browser tab icon and the home screen icon when someone adds the site to their phone | Square 512×512 PNG with a solid background (iPhones turn transparent areas black; they round the corners for you) |

Keep the page light: save artwork as WebP (around quality 75). The old 1.2MB background JPG became 120KB as WebP with no visible change.

To rebrand for a new event:

1. Replace the files above (same names), or add new ones and update the imports in `src/config/brand.ts`.
2. In `src/config/brand.ts`, set `appName`, `tagline`, `countdownYear` and `colors`.
   - `primary`, `secondary`, `tertiary` drive buttons, tabs, gradients and highlights.
     Light/dark shades are derived automatically (`bg-primary-50` … `bg-primary-700`).
   - `surface` is the menu bar and footer colour.
   - `highlight` is the call-to-action pink (dark `ink` text on it); `ink` is the heading colour on the light pages.
   - Layout and type for the theme live in `src/styles/_theme.scss` (headings use Protest Strike, loaded in `src/styles/_fonts.scss`).
   - `cold` / `hot` are the ends of the countdown "hotness" scale (accent colours that heat up towards #1).
3. Replace `app-icon.png`. The home screen name and colour come from `appName` and `colors.surface`.
   Optional: set `images.favicon` to use a different tab icon from the home screen one.

Preview the TV escalation with your new colours at `/?rehearsal#tv`.
