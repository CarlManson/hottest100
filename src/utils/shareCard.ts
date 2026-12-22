import type { CountdownResult, FamilyMember, Song } from '../types';
import { brand } from '../config/brand';
import { calculateScore } from './scoring';

const W = 1080;
const H = 1350;

export interface ShareCardInput {
  member: FamilyMember;
  /** AI nickname, if they have one */
  label?: string | null;
  songs: Song[];
  countdownResults: CountdownResult[];
  hottest200Results: CountdownResult[];
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

/** Shortens text with "…" until it fits */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * Draws a mate's top 10 as a 1080×1350 PNG (Instagram/WhatsApp friendly) in the brand colours.
 * Before the countdown it's their picks; once songs come in, each pick shows where it landed and the card shows the score.
 */
export async function drawShareCard({ member, label, songs, countdownResults, hottest200Results }: ShareCardInput): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const font = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
  const displayFont = `'Protest Strike', ${font}`;
  const { primary, secondary, tertiary, surface } = brand.colors;

  // Background: the signature gradient with a dark panel
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, primary);
  bg.addColorStop(0.5, tertiary);
  bg.addColorStop(1, secondary);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const logo = await loadImage(brand.images.logo);
  if (logo) {
    // Sized to fit above the title, whatever the logo's shape
    const scale = Math.min(520 / logo.width, 140 / logo.height);
    const lw = logo.width * scale;
    ctx.drawImage(logo, (W - lw) / 2, 32, lw, logo.height * scale);
  }

  const results = new Map([...countdownResults, ...hottest200Results].map((r) => [r.songId, r.position]));
  const started = results.size > 0;

  ctx.textAlign = 'center';
  ctx.fillStyle = 'white';
  ctx.font = `82px ${displayFont}`;
  ctx.fillText(fit(ctx, `${member.name}'s Top 10`, W - 120), W / 2, 250);
  if (label) {
    ctx.font = `700 34px ${font}`;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(fit(ctx, label, W - 160), W / 2, 302);
  }

  // Panel
  const panelX = 60;
  const panelY = 340;
  const panelW = W - 120;
  const panelH = 860;
  ctx.fillStyle = surface;
  roundRect(ctx, panelX, panelY, panelW, panelH, 36);
  ctx.fill();

  const votes = [...member.votes].sort((a, b) => a.rank - b.rank).slice(0, 10);
  const rowH = 78;
  votes.forEach((vote, i) => {
    const song = songs.find((s) => s.id === vote.songId);
    if (!song) return;
    const y = panelY + 44 + i * rowH;
    const position = results.get(song.id);

    // Rank bubble
    ctx.fillStyle = position ? primary : 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(panelX + 64, y + 26, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'white';
    ctx.textAlign = 'center';
    ctx.font = `28px ${displayFont}`;
    ctx.fillText(String(vote.rank), panelX + 64, y + 35);

    const textX = panelX + 112;
    const right = panelX + panelW - 40;
    const posWidth = position ? 110 : 0;
    ctx.textAlign = 'left';
    ctx.font = `700 32px ${font}`;
    ctx.fillStyle = 'white';
    ctx.fillText(fit(ctx, song.title, right - textX - posWidth), textX, y + 22);
    ctx.font = `500 24px ${font}`;
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText(fit(ctx, song.artist + (song.isAustralian ? '  ·  AUS' : ''), right - textX - posWidth), textX, y + 54);

    if (position) {
      ctx.textAlign = 'right';
      ctx.font = `42px ${displayFont}`;
      ctx.fillStyle = brand.colors.hot;
      ctx.fillText(`#${position}`, right, y + 42);
    }
  });

  // Footer line: winner pick before the countdown, score once it's running
  ctx.textAlign = 'center';
  ctx.fillStyle = 'white';
  const winner = member.winnerSongId ? songs.find((s) => s.id === member.winnerSongId) : undefined;
  if (started) {
    const score = calculateScore(member, countdownResults, hottest200Results);
    const hits = votes.filter((v) => results.has(v.songId)).length;
    ctx.font = `56px ${displayFont}`;
    ctx.fillText(`${score} pts · ${hits} of ${votes.length} in`, W / 2, 1268);
  } else if (winner) {
    ctx.font = `700 34px ${font}`;
    ctx.fillText(fit(ctx, `Tipped for #1: ${winner.title}`, W - 120), W / 2, 1262);
  }
  ctx.font = `600 26px ${font}`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(window.location.host || 'fairest100.au', W / 2, 1316);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not draw the card'))), 'image/png'),
  );
}

const cardFileName = (memberName: string) => `${memberName.replace(/[^\w-]+/g, '-').toLowerCase()}-top-10.png`;

/** Saves the card to the device */
export function downloadCard(blob: Blob, memberName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = cardFileName(memberName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens the phone's share sheet with the card, or downloads it where sharing files isn't supported */
export async function shareCard(blob: Blob, memberName: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], cardFileName(memberName), { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `${memberName}'s Top 10`, text: `${memberName}'s Hottest 100 picks on ${brand.appName}` });
      return 'shared';
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'cancelled';
      // Fall through to a download
    }
  }
  downloadCard(blob, memberName);
  return 'downloaded';
}
