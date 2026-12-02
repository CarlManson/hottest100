import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { FamilyMember } from '../types';
import { MateAvatar } from './MateAvatar';
import { Icon } from './icons/Icon';
import { photoToAvatar, svgToAvatar, MAX_PHOTO_BYTES } from '../utils/avatarImage';
import { AVATAR_CREDITS, AVATAR_STYLES, makeAvatarSvg, newAvatarSeed, type AvatarStyleId } from '../utils/avatarStyles';

type Mode = 'view' | 'photo' | 'cartoon';

const CARTOON_CHOICES = 6;
const PREVIEW = 176; // px, the crop circle

/** Picture section of the Manage mate box: upload a photo, make a cartoon, or go back to the fallback */
export const AvatarEditor: React.FC<{ member: FamilyMember }> = ({ member }) => {
  const { setMateAvatar, removeMateAvatar } = useApp();
  const [mode, setMode] = useState<Mode>('view');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  // Photo crop
  const [photo, setPhoto] = useState<{ file: File; url: string; w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // Cartoon maker
  const [styleId, setStyleId] = useState<AvatarStyleId>('adventurer');
  const [choices, setChoices] = useState<Array<{ seed: string; svg: string }>>([]);
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const closeEditor = () => {
    setMode('view');
    setPhoto(null);
    setChoices([]);
    setChosen(null);
    setError('');
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
      closeEditor();
    } catch (e) {
      setError(e instanceof Error && e.message ? friendly(e.message) : 'That didn’t work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) return setError('That file isn’t a picture.');
    if (file.size > MAX_PHOTO_BYTES) return setError('That photo is too big. Try a smaller one.');
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setPhoto({ file, url, w: img.naturalWidth, h: img.naturalHeight });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setMode('photo');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('Couldn’t open that picture. Try a JPEG or PNG.');
    };
    img.src = url;
  };

  // Same maths as photoToAvatar, scaled to the preview circle
  const crop = photo && (() => {
    const side = Math.min(photo.w, photo.h) / zoom;
    const scale = PREVIEW / side;
    const spareX = photo.w - side;
    const spareY = photo.h - side;
    const biasY = photo.h > photo.w ? 0.35 : 0.5;
    const sx = spareX * clamp01(0.5 + offset.x / 2);
    const sy = spareY * clamp01(biasY + offset.y / 2);
    return { scale, spareX, spareY, biasY, style: {
      backgroundImage: `url("${photo.url}")`,
      backgroundSize: `${photo.w * scale}px ${photo.h * scale}px`,
      backgroundPosition: `${-sx * scale}px ${-sy * scale}px`,
    } };
  })();

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || !crop) return;
    const d = drag.current;
    // Offsets run -1..1 across the spare room, so one unit = half the spare room on screen
    const unitX = (crop.spareX * crop.scale) / 2;
    const unitY = (crop.spareY * crop.scale) / 2;
    const minY = -2 * crop.biasY;
    const maxY = 2 * (1 - crop.biasY);
    setOffset({
      x: unitX > 0 ? Math.max(-1, Math.min(1, d.ox - (e.clientX - d.x) / unitX)) : 0,
      y: unitY > 0 ? Math.max(minY, Math.min(maxY, d.oy - (e.clientY - d.y) / unitY)) : 0,
    });
  };
  const onPointerUp = () => { drag.current = null; };

  const shuffle = async (style: AvatarStyleId = styleId) => {
    setError('');
    try {
      const seeds = Array.from({ length: CARTOON_CHOICES }, newAvatarSeed);
      const svgs = await Promise.all(seeds.map((seed) => makeAvatarSvg(style, seed)));
      setChoices(seeds.map((seed, i) => ({ seed, svg: svgs[i] })));
      setChosen(seeds[0]);
    } catch {
      setError('Couldn’t load the cartoon avatars. Check your connection and try again.');
    }
  };

  const openCartoon = () => {
    setMode('cartoon');
    setError('');
    void shuffle();
  };

  const pickStyle = (id: AvatarStyleId) => {
    setStyleId(id);
    void shuffle(id);
  };

  const chosenSvg = choices.find((c) => c.seed === chosen)?.svg;

  return (
    <div className="avatar-editor mb-6">
      <label className="block text-sm font-semibold mb-2 text-gray-700">Picture</label>

      {mode === 'view' && (
        <div className="avatar-editor-row">
          <MateAvatar member={member} size="4.5rem" className="avatar-editor-current" />
          <div className="avatar-editor-actions">
            <button type="button" className="avatar-editor-button" onClick={() => fileInput.current?.click()} disabled={busy}>
              <Icon name="camera" /> Upload a photo
            </button>
            <button type="button" className="avatar-editor-button" onClick={openCartoon} disabled={busy}>
              <Icon name="sparkle" /> Make a cartoon
            </button>
            {member.avatarPath && (
              <button
                type="button"
                className="avatar-editor-button avatar-editor-button--remove"
                disabled={busy}
                onClick={() => run(() => removeMateAvatar(member.id))}
              >
                <Icon name="close" /> Remove picture
              </button>
            )}
          </div>
        </div>
      )}
      <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={onPickFile} />

      {mode === 'photo' && photo && crop && (
        <div className="avatar-editor-panel">
          <div
            className="avatar-crop"
            style={{ width: PREVIEW, height: PREVIEW, ...crop.style }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            role="img"
            aria-label="Photo preview. Drag to move it."
          />
          <label className="avatar-zoom">
            <span>Zoom</span>
            <input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
          </label>
          <p className="avatar-editor-hint">Drag the photo to move it. Everyone can see it, TV mode included.</p>
          <div className="avatar-editor-confirm">
            <button
              type="button"
              className="avatar-editor-save"
              disabled={busy}
              onClick={() => run(async () => setMateAvatar(member.id, await photoToAvatar(photo.file, { zoom, offsetX: offset.x, offsetY: offset.y })))}
            >
              {busy ? 'Saving…' : 'Use this photo'}
            </button>
            <button type="button" className="avatar-editor-cancel" onClick={closeEditor} disabled={busy}>Cancel</button>
          </div>
        </div>
      )}

      {mode === 'cartoon' && (
        <div className="avatar-editor-panel">
          <div className="avatar-styles" role="radiogroup" aria-label="Style">
            {AVATAR_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={styleId === s.id}
                className={`avatar-style-chip ${styleId === s.id ? 'is-active' : ''}`}
                onClick={() => pickStyle(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="avatar-choices" role="radiogroup" aria-label="Pick one">
            {choices.length === 0
              ? Array.from({ length: CARTOON_CHOICES }, (_, i) => <span key={i} className="avatar-choice is-loading" />)
              : choices.map((c, i) => (
                  <button
                    key={c.seed}
                    type="button"
                    role="radio"
                    aria-checked={chosen === c.seed}
                    aria-label={`Avatar ${i + 1}`}
                    className={`avatar-choice ${chosen === c.seed ? 'is-chosen' : ''}`}
                    onClick={() => setChosen(c.seed)}
                  >
                    <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(c.svg)}`} alt="" />
                  </button>
                ))}
          </div>
          <div className="avatar-editor-confirm">
            <button
              type="button"
              className="avatar-editor-save"
              disabled={busy || !chosenSvg}
              onClick={() => chosenSvg && run(async () => setMateAvatar(member.id, await svgToAvatar(chosenSvg)))}
            >
              {busy ? 'Saving…' : 'Use this one'}
            </button>
            <button type="button" className="avatar-editor-cancel" onClick={() => void shuffle()} disabled={busy}>
              <Icon name="refresh" /> Shuffle
            </button>
            <button type="button" className="avatar-editor-cancel" onClick={closeEditor} disabled={busy}>Cancel</button>
          </div>
          <p className="avatar-credits">{AVATAR_CREDITS}</p>
        </div>
      )}

      {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
    </div>
  );
};

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n));
}

/** Storage and database errors in plain words */
function friendly(message: string): string {
  if (/row-level security|unauthori[sz]ed|permission|403/i.test(message)) return 'You can only change pictures for your own mates.';
  if (/payload too large|maximum allowed size|413/i.test(message)) return 'That picture is too big to save. Try another.';
  if (/bucket not found/i.test(message)) return 'Pictures aren’t switched on yet.';
  return message;
}
