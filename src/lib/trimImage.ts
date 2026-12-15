/**
 * Crop the transparent margins off a logo so every logo fills its box the same way (some Steam logos are
 * a small title floating in a big empty PNG). Keeps a little padding. Needs a CORS-enabled image; if the
 * pixels can't be read it resolves null and the caller shows the untrimmed image instead.
 */

/** Bounding box of pixels with alpha above the threshold. Exported for tests. */
export function opaqueBounds(data: Uint8ClampedArray, w: number, h: number, minAlpha = 40) {
  let top = -1, bottom = -1, left = w, right = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[row + x * 4 + 3] > minAlpha) {
        if (top < 0) top = y;
        bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  return top < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

/** A flat, fully opaque box (Steam's grey stand-in for a missing logo.png), not a cut-out logo. */
export function isStandIn(data: Uint8ClampedArray) {
  let lo = 255, hi = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) return false;
    const v = (data[i] + data[i + 1] + data[i + 2]) / 3;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return hi - lo < 24;
}

const memo = new Map<string, Promise<string | null | false>>();

/** The logo cropped to its visible part: a URL (the same one if already tight), null if it couldn't be read
 *  (no CORS) or is empty, false if it's a stand-in box rather than a logo. */
export function trimmedLogo(url: string, padFrac = 0.04): Promise<string | null | false> {
  let p = memo.get(url);
  if (p) return p;
  p = new Promise<string | null | false>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const W = img.naturalWidth, H = img.naturalHeight;
        if (!W || !H) return resolve(null);
        // measure on a downscaled copy (fast), crop the full-size one
        const s = Math.min(1, 400 / W);
        const mw = Math.max(1, Math.round(W * s)), mh = Math.max(1, Math.round(H * s));
        const m = document.createElement('canvas');
        m.width = mw;
        m.height = mh;
        const mc = m.getContext('2d', { willReadFrequently: true })!;
        mc.drawImage(img, 0, 0, mw, mh);
        const data = mc.getImageData(0, 0, mw, mh).data;
        if (isStandIn(data)) return resolve(false);
        const b = opaqueBounds(data, mw, mh);
        if (!b) return resolve(null);
        const pad = Math.round(Math.max(b.w, b.h) / s * padFrac);
        const x = Math.max(0, Math.floor(b.x / s) - pad), y = Math.max(0, Math.floor(b.y / s) - pad);
        const cw = Math.min(W - x, Math.ceil(b.w / s) + pad * 2), ch = Math.min(H - y, Math.ceil(b.h / s) + pad * 2);
        // already tight: no need for a copy
        if (cw > W * 0.97 && ch > H * 0.97) return resolve(url);
        const out = document.createElement('canvas');
        out.width = cw;
        out.height = ch;
        out.getContext('2d')!.drawImage(img, x, y, cw, ch, 0, 0, cw, ch);
        out.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : null), 'image/png');
      } catch {
        resolve(null); // tainted canvas (no CORS)
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
  memo.set(url, p);
  return p;
}
