// Event branding — the one place to update each year.
// Drop new artwork into src/assets/brand/ (keep the same filenames, or change the imports below).

import logo from '../assets/brand/logo.webp';
import mascot from '../assets/brand/mascot.webp';
import background from '../assets/brand/background.webp';
import backgroundTv from '../assets/brand/background-tv.webp';
import backgroundDark from '../assets/brand/background-dark.webp';
import appIcon from '../assets/brand/app-icon.png';

export const brand = {
  appName: 'Fairest 100',
  tagline: 'The Triple J Hottest 100 Voting Scorecard',

  // The year the countdown is FOR (e.g. 2026 for the Hottest 100 of 2026)
  countdownYear: 2026,

  images: {
    logo,
    // Character/badge/motif shown in the header corner. Set to null to hide it.
    mascot: mascot as string | null,
    background,
    backgroundTv,
    // Deep-water backdrop for the dark sections (timer page, tracker during the countdown, TV mode)
    backgroundDark,
    // Square app icon (512x512 PNG, solid background): browser tab, iPhone/Android home screen
    appIcon,
    // Optional different browser tab icon; falls back to appIcon
    favicon: null as string | null,
  },

  // Brand colours. The UI derives light/dark shades from these automatically.
  colors: {
    primary: '#2552c8',   // main brand colour (buttons, active tabs, highlights): the logo's "100" blue
    secondary: '#e04fb8', // second gradient colour: coral pink
    tertiary: '#7b5cf0',  // middle stop of the signature gradient: bubble violet
    surface: '#18235c',   // menu bar / dark panels: deep-water navy
    highlight: '#ff85e4', // call-to-action pink (dark text on it)
    ink: '#18235c',       // headings and big numbers on the light pages
    // Countdown "hotness" scale used for accents that heat up as the countdown nears #1
    cold: '#3fc8e4',
    hot: '#ff5fcf',
    // Where the heat scale ends at #1: it runs the long way round the colour wheel from `cold`
    // (cyan, blue, purple, pink, red), so the top songs finish on a fiery orange
    heatPeak: '#ff6a1f',
  },

  // Optional live radio stream for the "Listen live" button. Leave unset to hide it.
  streamUrl: (import.meta.env.VITE_STREAM_URL as string | undefined) || undefined,

  // Google Cast receiver app ID for the "Cast" button in TV mode (from the Cast developer console,
  // pointing at /cast-receiver.html). Not a secret. Leave null to hide the button.
  castAppId: (import.meta.env.VITE_CAST_APP_ID as string | undefined) || ('535FEFDA' as string | null),

  // Song alerts when the app is closed (web push, via the send-push function). Set to false to turn
  // push off; alerts then only arrive while the app is open in the background.
  push: (import.meta.env.VITE_PUSH as string | undefined) !== 'off',
};

export const COUNTDOWN_YEAR = brand.countdownYear;
export const BROADCAST_YEAR = brand.countdownYear + 1;

export function applyBrand() {
  const root = document.documentElement.style;
  const { colors, images } = brand;
  root.setProperty('--brand-primary', colors.primary);
  root.setProperty('--brand-secondary', colors.secondary);
  root.setProperty('--brand-tertiary', colors.tertiary);
  root.setProperty('--brand-surface', colors.surface);
  root.setProperty('--brand-highlight', colors.highlight);
  root.setProperty('--brand-ink', colors.ink);
  root.setProperty('--hotness-cold', colors.cold);
  root.setProperty('--hotness-hot', colors.hot);
  root.setProperty('--hotness-peak', colors.heatPeak);
  root.setProperty('--brand-background', `url(${images.background})`);
  root.setProperty('--brand-background-tv', `url(${images.backgroundTv})`);
  root.setProperty('--brand-background-dark', `url(${images.backgroundDark})`);
  root.setProperty('--brand-mascot', images.mascot ? `url(${images.mascot})` : 'none');

  document.title = brand.appName;
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon && images.favicon) {
    icon.href = images.favicon;
    icon.removeAttribute('type');
  }
}
