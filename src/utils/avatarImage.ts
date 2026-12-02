// Turns a photo (or a made-up cartoon SVG) into a small square avatar before upload.
// Re-drawing on a canvas also drops the photo's hidden details (location, camera) from the file.
import { AVATAR_SIZE } from './avatar';

export interface AvatarImage {
  blob: Blob;
  ext: 'webp' | 'jpg' | 'png';
}

/** Biggest photo we'll try to read (phones make 5-12 MB photos) */
export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

async function loadImage(src: Blob | string): Promise<HTMLImageElement> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    if (typeof src !== 'string') URL.revokeObjectURL(url);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** WebP where the browser can make it (older Safari can't), JPEG otherwise */
async function encode(canvas: HTMLCanvasElement): Promise<AvatarImage> {
  const webp = await canvasToBlob(canvas, 'image/webp', 0.85);
  if (webp && webp.type === 'image/webp') return { blob: webp, ext: 'webp' };
  const jpeg = await canvasToBlob(canvas, 'image/jpeg', 0.86);
  if (jpeg) return { blob: jpeg, ext: 'jpg' };
  throw new Error('This browser could not make the picture.');
}

/**
 * The middle square of a photo, shrunk to AVATAR_SIZE. On tall photos the square sits a little
 * above the middle, where faces usually are. `zoom` (1 to 3) crops tighter; `offsetX/Y` (-1 to 1)
 * slide the square across the spare room.
 */
export async function photoToAvatar(file: Blob, opts: { zoom?: number; offsetX?: number; offsetY?: number } = {}): Promise<AvatarImage> {
  if (!file.type.startsWith('image/')) throw new Error('That file isn’t a picture.');
  if (file.size > MAX_PHOTO_BYTES) throw new Error('That photo is too big. Try a smaller one.');
  let img: HTMLImageElement;
  try {
    img = await loadImage(file);
  } catch {
    throw new Error('Couldn’t open that picture. Try a JPEG or PNG.');
  }
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const zoom = Math.min(3, Math.max(1, opts.zoom ?? 1));
  const side = Math.min(w, h) / zoom;
  const spareX = w - side;
  const spareY = h - side;
  const biasY = h > w ? 0.35 : 0.5; // portraits: favour the top half
  const sx = spareX * clamp01(0.5 + (opts.offsetX ?? 0) / 2);
  const sy = spareY * clamp01(biasY + (opts.offsetY ?? 0) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not make the picture.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  return encode(canvas);
}

/** A cartoon avatar (SVG text from DiceBear) drawn onto a square, ready to upload like a photo */
export async function svgToAvatar(svg: string): Promise<AvatarImage> {
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not make the picture.');
  ctx.drawImage(img, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  return encode(canvas);
}

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n));
}
