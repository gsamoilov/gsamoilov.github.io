import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';

/** Every custom emoji is stored at this size (square). */
export const EMOJI_PX = 64;
const VIEW = 240; // the crop window on screen

/** Encode a canvas small: WebP where the browser can (Safari can't, it falls back to PNG). */
function encode(c: HTMLCanvasElement): string {
  const webp = c.toDataURL('image/webp', 0.85);
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png');
}

/**
 * Pick a picture, then frame it yourself: drag it about inside the square and zoom with the slider. What's in the
 * square becomes a 64×64 emoji you use as :name: in your bio.
 */
export function EmojiCropper({ taken, onDone, onClose }: { taken: string[]; onDone: (e: { n: string; d: string }) => void; onClose: () => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1); // 1 = the picture just covers the square
  const [off, setOff] = useState({ x: 0, y: 0 }); // the picture's top-left, in on-screen px, relative to the square
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const base = img ? VIEW / Math.min(img.naturalWidth, img.naturalHeight) : 1; // scale that makes it cover
  const w = img ? img.naturalWidth * base * zoom : 0, h = img ? img.naturalHeight * base * zoom : 0;
  // keep the square covered: the picture can't be dragged off any edge
  const clamp = (x: number, y: number) => ({ x: Math.min(0, Math.max(VIEW - w, x)), y: Math.min(0, Math.max(VIEW - h, y)) });
  useEffect(() => setOff((o) => clamp(o.x, o.y)), [zoom, img]);
  /** zoom about the middle of the square, not its corner */
  const zoomTo = (z: number) => {
    const c = VIEW / 2, k = z / zoom;
    setOff({ x: c - (c - off.x) * k, y: c - (c - off.y) * k });
    setZoom(z);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const pick = (f: File | undefined) => {
    setErr('');
    if (!f) return;
    if (!f.type.startsWith('image/')) return setErr('That isn’t a picture.');
    const url = URL.createObjectURL(f);
    const i = new Image();
    i.onload = () => {
      setImg(i);
      setZoom(1);
      const b = VIEW / Math.min(i.naturalWidth, i.naturalHeight);
      setOff({ x: (VIEW - i.naturalWidth * b) / 2, y: (VIEW - i.naturalHeight * b) / 2 }); // start centred
      if (!name) setName(f.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20));
    };
    i.onerror = () => setErr('Couldn’t open that picture.');
    i.src = url;
  };

  const n = name.toLowerCase();
  const nameErr = !/^[a-z0-9_]{2,20}$/.test(n) ? '2–20 letters, numbers or _' : taken.includes(n) ? 'You already have one with that name' : '';
  const save = () => {
    if (!img || nameErr) return;
    const c = document.createElement('canvas');
    c.width = c.height = EMOJI_PX;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    const k = 1 / (base * zoom); // on-screen px → picture px
    ctx.drawImage(img, -off.x * k, -off.y * k, VIEW * k, VIEW * k, 0, 0, EMOJI_PX, EMOJI_PX);
    const d = encode(c);
    if (d.length > 15_000) return setErr('That picture is too detailed to fit. Try zooming in.');
    onDone({ n, d });
  };

  return createPortal(
    <div class="picker-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="picker emoji-crop" role="dialog" aria-modal="true" aria-labelledby="ec-title">
        <div class="picker-head">
          <h2 id="ec-title">New emoji</h2>
          <button class="picker-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        {!img ? (
          <label class="ec-drop">
            <input type="file" accept="image/*" onChange={(e) => pick((e.target as HTMLInputElement).files?.[0])} />
            <b>Choose a picture</b>
            <span class="set-help">You'll frame it next. It's saved as a small square.</span>
          </label>
        ) : (
          <>
            <div
              class="ec-view"
              style={{ width: `${VIEW}px`, height: `${VIEW}px` }}
              onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y }; }}
              onPointerMove={(e) => { const d = drag.current; if (d) setOff(clamp(d.ox + e.clientX - d.x, d.oy + e.clientY - d.y)); }}
              onPointerUp={() => (drag.current = null)}
            >
              <img src={img.src} alt="" draggable={false} style={{ width: `${w}px`, height: `${h}px`, transform: `translate(${off.x}px, ${off.y}px)` }} />
            </div>
            <label class="ec-zoom"><span>Zoom</span><input type="range" min={1} max={4} step={0.01} value={zoom} onInput={(e) => zoomTo(+(e.target as HTMLInputElement).value)} /></label>
            <label class="ec-name">
              <span>Name</span>
              <span class="handle-input"><span class="muted">:</span><input class="text-input" maxLength={20} value={name} style={{ width: `${Math.max(3, name.length) + 1}ch` }} onInput={(e) => setName((e.target as HTMLInputElement).value.replace(/\s/g, '_'))} /><span class="muted">:</span></span>
            </label>
            {nameErr && <p class="small form-err">{nameErr}</p>}
          </>
        )}
        {err && <p class="small form-err">{err}</p>}
        <div class="profile-actions">
          <button class="btn btn-primary" disabled={!img || !!nameErr} onClick={save}>Add emoji</button>
          <button class="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
