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

/**
 * A tree that sways when the pointer brushes past it, springs back, and reports how hard it was shaken
 * (so the effect can shed snow/leaves).
 */
export class Swayer {
  angle = 0;
  vel = 0;
  constructor(public x: number, public baseY: number, public height: number, public width: number, public seed = Math.random() * 100) {}
  /** returns the shake impulse this frame (0 if untouched) */
  update(m: Mouse, t: number): number {
    let hit = 0;
    if (m.active && Math.abs(m.x - this.x) < this.width * 0.6 && m.y > this.baseY - this.height && m.y < this.baseY) {
      // a light rustle, not a swing: small push, stiff spring, heavy damping
      const push = clamp(m.vx * 0.0012, -0.012, 0.012);
      if (Math.abs(push) > 0.0012) {
        this.vel += push;
        // reported 4× so shedding (snow/leaves) stays as generous as before
        hit = Math.abs(push) * 4;
      }
    }
    // gentle idle breeze + spring back
    const breeze = Math.sin(t * 0.9 + this.seed) * 0.004;
    this.vel += (-this.angle * 0.09) + breeze * 0.03;
    this.vel *= 0.85;
    this.angle += this.vel;
    return hit;
  }
}

/** Fade-in alpha for scenery layers so busy art stays behind the content. */
export const SCENERY_ALPHA = 0.85;

/** Tell the app something badge-worthy happened (it decides whether that earns a badge). */
export const badgeEvent = (id: string) => dispatchEvent(new CustomEvent('samoilov:badge', { detail: id }));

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
