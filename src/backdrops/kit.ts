/** Shared pieces for the animated theme backgrounds. */

/** Screen px per art pixel in the pixel-art backgrounds (w, h: the viewport in CSS px). The save point's pixel
 *  filter reads this too, so its pixels are exactly the background's size. */
export function artPixel(kind: string, w: number, h: number): number {
  if (kind === 'summit') return Math.min(6, Math.max(3, Math.round(Math.min(w, h * 1.3) / 230)));
  if (kind === 'phosphor') return w < 700 ? 3 : 4;
  if (kind === 'sandbox') return w > 2200 ? 3 : 2;
  return 3; // ruins
}

export interface Mouse {
  x: number;
  y: number;
  /** pointer velocity in px/frame, smoothed */
  vx: number;
  vy: number;
  down: boolean;
  active: boolean;
  /** -0.5 … 0.5 across the screen, for parallax */
  nx: number;
  ny: number;
}

export interface Frame {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** seconds since start */
  t: number;
  /** seconds since last frame (capped) */
  dt: number;
  mouse: Mouse;
  /** on the home page? Scenes are only playable there (clicks and keys never reach them anywhere else),
   *  so their game bits (berries to collect, the Dead Eye gun and meter…) hide on other pages */
  home: boolean;
  /** false on the catch-up steps that draw nothing: skip costly offscreen work there */
  paint: boolean;
}

export interface Effect {
  resize(w: number, h: number): void;
  frame(f: Frame): void;
  click?(x: number, y: number, f: Frame): void;
  /** most device pixels per CSS pixel this effect needs (default: the screen's, capped at 1.5) */
  maxDpr?: number;
  /** also react to fingers (most effects are cursor-only on touch screens) */
  touch?: boolean;
  /** a key pressed anywhere on the page (not while typing in a field) */
  key?(key: string): void;
  /** the scene moves with the page scroll (so it keeps drawing while the page scrolls, even on phones) */
  scrolls?: boolean;
  /** true while the effect is holding the pointer (dragging something): the page shouldn't scroll */
  capturing?(): boolean;
  /** debug panel buttons: make the scene's rare events happen now */
  dev?: Record<string, () => void>;
}

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
/**
 * A hard-edged filled circle made of 1-px rows (no anti-aliasing), for pixel art. Pixel art used to be drawn
 * with arc() and then thresholded with getImageData, but Firefox's anti-fingerprinting scrambles canvas
 * read-backs, which turned the clouds into noise; this never reads the canvas.
 */
export function pixelDisc(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  cx = Math.round(cx);
  cy = Math.round(cy);
  const R = Math.max(0.5, r);
  for (let dy = -Math.floor(R); dy <= Math.floor(R); dy++) {
    const half = Math.floor(Math.sqrt(R * R - dy * dy));
    g.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
  }
}

export const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

/** Simple particle with life, for sparks, leaves, snow puffs, bubbles… */
export interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number; // 1 → 0
  decay: number;
  r: number;
  c: string;
  rot: number;
  vr: number;
  kind: number;
}
export const bit = (o: Partial<Bit> & { x: number; y: number }): Bit => ({ vx: 0, vy: 0, life: 1, decay: 0.01, r: 2, c: '#fff', rot: 0, vr: 0, kind: 0, ...o });

/** Advance and cull a list of bits; gravity in px/frame². */
export function stepBits(bits: Bit[], gravity = 0, drag = 0.99): Bit[] {
  for (const b of bits) {
    b.vx *= drag;
    b.vy = b.vy * drag + gravity;
    b.x += b.vx;
    b.y += b.vy;
    b.rot += b.vr;
    b.life -= b.decay;
  }
  return bits.filter((b) => b.life > 0);
}


/** Tell the app something badge-worthy happened (it decides whether that earns a badge). */
export const badgeEvent = (id: string) => dispatchEvent(new CustomEvent('samoilov:badge', { detail: id }));
/** Counts towards a badge on this device, across visits (rare sights), and earns it at `goal`. */
export function badgeCount(id: string, goal: number, by = 1) {
  try {
    const k = `samoilov:tally:${id}`, n = Number(localStorage.getItem(k) ?? 0) + by;
    localStorage.setItem(k, String(n));
    if (n >= goal) badgeEvent(id);
  } catch { /* storage blocked */ }
}

/** '#rrggbb' (or '#rgb') → 'rgba(r,g,b,a)'. Anything else is returned unchanged. */
export function hexA(c: string, a: number) {
  let h = c.trim();
  if (!h.startsWith('#')) return h;
  if (h.length === 4) h = '#' + [...h.slice(1)].map((x) => x + x).join('');
  const n = parseInt(h.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const sprites = new Map<string, HTMLCanvasElement>();
/**
 * A soft glowing dot, drawn once per colour and reused. Much cheaper than canvas shadowBlur, which re-blurs
 * every shape every frame.
 */
export function glowSprite(c: string): HTMLCanvasElement {
  let s = sprites.get(c);
  if (s) return s;
  s = document.createElement('canvas');
  s.width = s.height = 64;
  const g = s.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, hexA(c, 1));
  grd.addColorStop(0.16, hexA(c, 1));
  grd.addColorStop(0.3, hexA(c, 0.4));
  grd.addColorStop(1, hexA(c, 0));
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  sprites.set(c, s);
  return s;
}
/** Draw a glowing dot of core radius r (the glow reaches about 6r). */
export function drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, a = 1) {
  const R = r * 6;
  ctx.globalAlpha = a;
  ctx.drawImage(glowSprite(c), x - R, y - R, R * 2, R * 2);
}

/** Draw a glowing streak ending at (x, y), pointing along (vx, vy): a spark or comet with its tail. r: core radius. */
export function drawStreak(ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number, len: number, r: number, c: string, a = 1) {
  const v = Math.hypot(vx, vy) || 1, R = r * 6;
  ctx.save();
  ctx.transform(vx / v, vy / v, -vy / v, vx / v, x, y);
  ctx.globalAlpha = a;
  ctx.drawImage(glowSprite(c), -len - R * 0.4, -R * 0.5, len + R * 0.8, R);
  ctx.restore();
}

const ringSprites = new Map<string, HTMLCanvasElement>();
/** Draw a soft ring of light, bright at radius r and trailing off inwards (a shockwave). Cached per colour. */
export function drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, a = 1) {
  // a big ring keeps a thin edge instead of swelling into a tube: the soft sprite hands over to outlines
  // (which only touch the pixels of the edge: a stretched sprite would blend the whole screen)
  const thin = Math.max(0, Math.min(1, (r - 70) / 90));
  if (thin > 0) {
    ctx.strokeStyle = c;
    for (const [wd, al] of [[0.09, 0.1], [0.05, 0.16], [0.025, 0.26], [0.01, 0.4]]) {
      ctx.globalAlpha = Math.max(0, a * thin * al);
      ctx.lineWidth = Math.min(r * wd, wd * 420) + 0.6;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (thin >= 1) return;
  a *= 1 - thin;
  let s = ringSprites.get(c);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = 256;
    const g = s.getContext('2d')!, gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [k, v] of [[0.55, 0], [0.82, 0.12], [0.93, 1], [0.95, 0.85], [1, 0]]) gr.addColorStop(k, hexA(c, v));
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    ringSprites.set(c, s);
  }
  const R = r / 0.93;
  ctx.globalAlpha = Math.max(0, a);
  ctx.drawImage(s, x - R, y - R, R * 2, R * 2);
}

/**
 * Is the page drawn on top of this point (the save point, the home hero's text/buttons, the bars)?
 * Backgrounds use it to put things people should see or click (bottles, strawberries) in the open.
 */
export function pageCovers(x: number, y: number, w: number, h: number, pad = 30) {
  if (y < 80 || y > h - 40 || x < 20 || x > w - 20) return true;
  const hit = (r: DOMRect) => r.width && x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
  for (const el of document.querySelectorAll('.topnav, .tabbar')) if (hit(el.getBoundingClientRect())) return true;
  // the 3D save point: its box is much bigger than the gem drawn in it, so only the round middle counts
  for (const el of document.querySelectorAll('.crystal')) {
    const r = el.getBoundingClientRect();
    if (r.width && Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2) < Math.min(r.width, r.height) * 0.36 + pad) return true;
  }
  // the hero's text and buttons: what's actually drawn (each line of a headline), not the whole block, which
  // runs the full column width even where a line ends early
  const range = document.createRange();
  for (const el of document.querySelectorAll('.hero-inner > :not(.crystal)')) {
    if (!hit(el.getBoundingClientRect())) continue;
    range.selectNodeContents(el);
    for (const r of range.getClientRects()) if (hit(r)) return true;
  }
  return false;
}

/** A 5×7 pixel font with one-pixel strokes (each letter: 7 rows of 5 bits, top row first), for bossTitle. */
const PIXEL_FONT: Record<string, string> = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110', J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  '!': '00100 00100 00100 00100 00100 00000 00100', ' ': '00000 00000 00000 00000 00000 00000 00000',
};

/**
 * A big pixel title over the middle of the screen, above the page (so the hero's text can't hide it), for a
 * boss waking or beaten in a background scene: PIXEL_FONT letters with a drop shadow, scaled up with hard edges.
 */
export function bossTitle(lines: string[], [top, bottom]: [string, string]) {
  document.querySelector('.boss-title')?.remove();
  const GW = 6, GH = 10; // a letter's cell (with spacing), a line's height, in font pixels
  const cols = Math.max(...lines.map((l) => l.length)) * GW + 3, rows = lines.length * GH + 1;
  const k = Math.max(2, Math.min(4, Math.floor((innerWidth * 0.9) / cols))); // screen px per font pixel
  // at the top, just under the nav bar: clear of the page's own text
  const y = (document.querySelector('.topnav')?.getBoundingClientRect().bottom ?? 0) + 14;
  const c = document.createElement('canvas');
  c.width = cols;
  c.height = rows;
  const g = c.getContext('2d')!;
  const on: [number, number][] = [];
  lines.forEach((line, li) => {
    const x0 = Math.floor((cols - line.length * GW) / 2) + 1;
    [...line.toUpperCase()].forEach((ch, i) => {
      PIXEL_FONT[ch]?.split(' ').forEach((row, y) => [...row].forEach((b, x) => b === '1' && on.push([x0 + i * GW + x, 1 + li * GH + y])));
    });
  });
  g.fillStyle = '#0a060e'; // a one-pixel drop shadow, down and right
  for (const [x, y] of on) g.fillRect(x + 1, y + 1, 1, 1);
  // a gradient down each letter, one colour per font-pixel row (so it stays pixel-crisp)
  const mix = (y: number) => {
    const f = (((y - 1) % GH) / 6), a = parseInt(top.slice(1), 16), b = parseInt(bottom.slice(1), 16);
    const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - f) + ((b >> sh) & 255) * f);
    return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
  };
  for (const [x, y] of on) {
    g.fillStyle = mix(y);
    g.fillRect(x, y, 1, 1);
  }
  c.className = 'boss-title';
  c.setAttribute('role', 'status');
  c.setAttribute('aria-label', lines.join(' '));
  c.style.cssText = `position:fixed;left:50%;top:${y}px;z-index:95;pointer-events:none;image-rendering:pixelated;width:${cols * k}px;height:${rows * k}px;transform:translateX(-50%);filter:drop-shadow(0 0 ${k * 4}px rgba(0,0,0,.55));transition:opacity .5s;opacity:0`;
  document.body.append(c);
  requestAnimationFrame(() => (c.style.opacity = '1'));
  setTimeout(() => (c.style.opacity = '0'), 2800);
  setTimeout(() => c.remove(), 3400);
}

// ---------- painted scenery (built once per resize, then only ever drawn as an image) ----------

export type Layer = HTMLCanvasElement & { lw: number; lh: number };
/** An offscreen picture lw × lh CSS px, at the screen's sharpness (or `scale`); draw it with put(). */
export function layer(lw: number, lh: number, paint: (g: CanvasRenderingContext2D) => void, scale = Math.min(devicePixelRatio || 1, 1.5)): Layer {
  const c = document.createElement('canvas') as Layer;
  c.lw = lw;
  c.lh = lh;
  c.width = Math.max(1, Math.round(lw * scale));
  c.height = Math.max(1, Math.round(lh * scale));
  const g = c.getContext('2d')!;
  g.scale(c.width / lw, c.height / lh);
  paint(g);
  return c;
}
/** Draw a layer; `from`: skip its (empty) rows above that y, which are paid for like any others. */
export function put(ctx: CanvasRenderingContext2D, l: Layer | null, x = 0, y = 0, from = 0) {
  if (!l) return;
  // a full-screen layer lands on whole device pixels: a plain copy, where a fraction would re-filter all of it
  if (l.lw >= innerWidth) x = (Math.round((x * l.width) / l.lw) * l.lw) / l.width;
  const sy = Math.round((from * l.height) / l.lh), top = (sy * l.lh) / l.height;
  ctx.drawImage(l, 0, sy, l.width, l.height - sy, x, y + top, l.lw, l.lh - top);
}

const smooth = (t: number) => t * t * (3 - 2 * t);
/**
 * Soft cloudy noise in one colour (smoke, fog, nebulae), fading out at the top and bottom. It's small and meant to be stretched: W × H are its own
 * pixels, `cells` how many blobs across. It repeats left to right, so it can scroll for ever.
 */
export function haze(W: number, H: number, cells: number, c: string, lo = 0.4, hi = 0.8, octaves = 4): HTMLCanvasElement {
  const n = parseInt(c.slice(1), 16), out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d')!, img = g.createImageData(W, H);
  const grids = Array.from({ length: octaves }, (_, o) => {
    const gw = cells << o, gh = Math.ceil((gw * H) / W) + 2;
    return { gw, v: Float32Array.from({ length: gw * gh }, () => Math.random()) };
  });
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i += 4) {
      let v = 0, amp = 0.5, sum = 0;
      for (const { gw, v: G } of grids) {
        const fx = (x / W) * gw, fy = (y / W) * gw, x0 = Math.floor(fx), y0 = Math.floor(fy);
        const u = smooth(fx - x0), k = smooth(fy - y0), x1 = (x0 + 1) % gw, r0 = y0 * gw, r1 = r0 + gw;
        v += amp * ((G[r0 + x0] * (1 - u) + G[r0 + x1] * u) * (1 - k) + (G[r1 + x0] * (1 - u) + G[r1 + x1] * u) * k);
        sum += amp;
        amp *= 0.5;
      }
      const a = smooth(clamp((v / sum - lo) / (hi - lo), 0, 1)) * Math.min(1, Math.sin((Math.PI * (y + 0.5)) / H) * 1.6);
      img.data[i] = n >> 16;
      img.data[i + 1] = (n >> 8) & 255;
      img.data[i + 2] = n & 255;
      img.data[i + 3] = a * 255;
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}
/** Draw a haze stretched over x, y, W × H, scrolled sideways by `shift` px (it wraps). */
export function drawHaze(ctx: CanvasRenderingContext2D, z: HTMLCanvasElement | null, shift: number, y: number, W: number, H: number, a: number) {
  if (!z) return;
  const x = -(((shift % W) + W) % W);
  ctx.globalAlpha = a;
  ctx.drawImage(z, x, y, W + 1, H);
  if (x + W < innerWidth) ctx.drawImage(z, x + W, y, W + 1, H);
  ctx.globalAlpha = 1;
}

/**
 * A painted cumulus: heaps of small puffs, each lit from the (lx, ly) side, on a flat base that melts away.
 * Colours: light, middle, shade.
 */
export function cumulus(W: number, H: number, [light, mid, shade]: [string, string, string], lx: number, ly: number): Layer {
  return layer(W, H, (g) => {
    const lumps = Array.from({ length: 5 }, (_, i) => ({ x: 0.2 + i * 0.15 + rand(-0.05, 0.05), h: rand(0.35, 0.65) * (1 - Math.abs(i - 2) * 0.17) }));
    lumps[1 + Math.floor(rand(0, 3))].h = 0.8; // one tower
    const top = (x: number) => Math.max(0.06, ...lumps.map((l) => l.h * Math.sqrt(Math.max(0, 1 - ((x - l.x) / 0.17) ** 2)))) * clamp(Math.min(x, 1 - x) * 7, 0, 1);
    const puffs: [number, number, number][] = [];
    for (let i = 0; i < 230; i++) {
      const u = rand(0.05, 0.95), t = top(u), v = rand(0, 1), r = H * (0.05 + 0.1 * t) * rand(0.6, 1.15) * (0.75 + v * 0.5);
      puffs.push([u * W, H * (0.86 - t * (1 - v) * 0.8) + r * 0.3, r]);
    }
    puffs.sort((a, b) => a[1] - b[1]); // back (high) to front (low)
    for (const [x, y, r] of puffs) {
      const gr = g.createRadialGradient(x + lx * r * 0.6, y + ly * r * 0.6, r * 0.1, x, y, r);
      gr.addColorStop(0, light);
      gr.addColorStop(0.55, mid);
      gr.addColorStop(1, hexA(mid, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    // shade gathers in the belly, then the base melts into the sky
    g.globalCompositeOperation = 'source-atop';
    const sh = g.createLinearGradient(0, H * 0.25, 0, H * 0.9);
    sh.addColorStop(0, hexA(shade, 0));
    sh.addColorStop(1, hexA(shade, 0.85));
    g.fillStyle = sh;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    const base = g.createLinearGradient(0, H * 0.78, 0, H * 0.97);
    base.addColorStop(0, 'rgba(0,0,0,0)');
    base.addColorStop(1, '#000');
    g.fillStyle = base;
    g.fillRect(0, H * 0.7, W, H * 0.3);
  });
}

/**
 * One painted mountain: a ragged outline, a wandering ridge that splits it into a lit and a shaded side, ribs
 * running down both, snow with a torn lower edge, and haze swallowing its foot.
 */
export function mountain(g: CanvasRenderingContext2D, x: number, base: number, half: number, H: number, c: { lit: string; dark: string; snow?: string; haze: string }, sunLeft = true) {
  const N = 14, side = (dir: number) => Array.from({ length: N + 1 }, (_, i) => {
    const k = i / N; // 0 at the top
    return [x + dir * half * k ** 1.12 + (i && i < N ? rand(-1, 1) * half * 0.035 : 0), base - H * (1 - k) + (i && i < N ? rand(-1, 1) * H * 0.02 : 0)] as [number, number];
  });
  const L = side(-1), R = side(1);
  let rx = 0;
  const ridge = L.map(([, y], i) => [x + (rx += i ? rand(-0.55, 0.6) * half * 0.09 : 0), y] as [number, number]);
  const trace = (pts: [number, number][]) => {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
  };
  g.save();
  trace([...L.slice().reverse(), ...R]);
  g.clip();
  g.fillStyle = c.lit;
  g.fillRect(x - half * 1.1, base - H * 1.05, half * 2.2, H * 1.1);
  if (c.snow) {
    g.fillStyle = c.snow;
    g.beginPath();
    g.moveTo(x - half, base - H * 1.1);
    // its lower edge wanders, with tongues of snow lying in the gullies
    let low = rand(0.5, 0.6);
    for (let u = 0; u < 1; u += rand(0.012, 0.05)) {
      low = clamp(low + rand(-0.09, 0.09), 0.42, 0.7);
      g.lineTo(x - half * 0.62 + u * half * 1.24, base - H * (low - (Math.random() < 0.18 ? rand(0.05, 0.16) : 0)));
    }
    g.lineTo(x + half, base - H * 1.1);
    g.fill();
  }
  // ribs: thin wedges falling away from the ridge
  for (let i = 0; i < 16; i++) {
    const s = ridge[1 + Math.floor(rand(0, N - 3))], dir = i % 2 ? 1 : -1, len = rand(0.2, 0.5) * H;
    g.fillStyle = hexA(c.dark, rand(0.12, 0.3));
    trace([[s[0], s[1]], [s[0] + dir * len * 0.62 * (half / H), s[1] + len], [s[0] + dir * len * 0.32 * (half / H), s[1] + len * 1.05]]);
    g.fill();
  }
  g.fillStyle = hexA(c.dark, 0.62);
  trace([...ridge, ...(sunLeft ? R : L).slice().reverse()]);
  g.fill();
  const hz = g.createLinearGradient(0, base - H * 0.75, 0, base);
  hz.addColorStop(0, hexA(c.haze, 0));
  hz.addColorStop(1, c.haze);
  g.fillStyle = hz;
  g.fillRect(x - half * 1.1, base - H, half * 2.2, H * 1.1);
  g.restore();
}

/** A spruce: ragged, drooping tiers of boughs, clumps of snow lying along them (`snow`: how much, 0–1). */
export function spruce(g: CanvasRenderingContext2D, x: number, base: number, ph: number, color: string, snow: number, snowCol = '#e4eff8') {
  const tiers = Math.round(rand(12, 17)), lean = rand(-0.03, 0.03) * ph, fat = rand(0.16, 0.23), up = (ph / tiers) * 1.9;
  g.fillStyle = color;
  g.fillRect(x - ph * 0.012, base - ph * 0.12, ph * 0.024, ph * 0.13);
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers, y = base - ph * 0.05 - k * ph * 0.87, tw = ph * fat * (1 - k) ** 0.8 + ph * 0.01, cx = x + lean * k;
    for (const dir of [-1, 1]) {
      const W = tw * rand(0.7, 1.15), at = (u: number) => [cx + dir * W * u, y - up * (1 - u) ** 2 * 0.8 + u * u * ph * 0.012] as const; // along the bough
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(cx, y - up);
      for (let q = 1; q <= 5; q++) g.lineTo(...at(q / 5));
      for (let q = 9; q >= 0; q--) g.lineTo(cx + dir * W * (q / 10), y + (q % 2 ? rand(0.018, 0.034) : 0) * ph * (0.5 + q / 12));
      g.fill();
      if (!snow) continue;
      g.fillStyle = snowCol;
      for (let u = rand(0.15, 0.3); u < 1; u += rand(0.06, 0.13)) {
        if (Math.random() > snow) continue;
        const [px, py] = at(u), r = W * rand(0.05, 0.11);
        g.globalAlpha = rand(0.55, 0.95);
        g.beginPath();
        g.ellipse(px, py + r * 0.1, r, r * 0.36, dir * (0.75 - u * 0.5), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }
  }
}
