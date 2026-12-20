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
