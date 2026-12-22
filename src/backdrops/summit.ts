/**
 * Summit: a pixel-art mountain at sunset, in pinks and violets (drawn at low resolution, then scaled up
 * with hard edges, so it reads as pixel art at any screen size).
 * - an indigo-to-pink sky with streaky clouds, pale ranges far away
 * - the summit: a snow-capped peak over old brick ruins, a red flag snapping in the wind
 * - a cove cut into the mountain's side with a little campfire flickering inside
 * - a sea of pink clouds drifting round the mountain's foot; snow blowing sideways, gusts now and then
 * - now and then a shadow twin shows up: a deep violet cursor with vivid magenta hair streaming behind and orange
 *   eyes, following the path your cursor took a second ago. It stays a few seconds, then vanishes in a puff
 * - click: a little pixel ring pops and a few pink and white sparkles fly off
 * - five strawberries (some on ledges, some flying on little wings), placed where the page doesn't cover
 *   them. Click all five and a golden one appears by the flag: catch it for a secret badge.
 */
import { artPixel, badgeEvent, bit, clamp, drawGlow, pixelDisc, rand, stepBits, type Bit, type Effect, pageCovers } from './kit';

/** pixel sprites: one character per pixel */
// a plump berry: a leafy crown with a stem, a shine top-left, shade bottom-right, rows of pale seeds
const BERRY = [
  '....d....',
  '.gg.d.gg.',
  '..gGgGg..',
  '.rgGrGgr.',
  'rhhrrrsrR',
  'rhsrrrrrR',
  'rrrrsrrsR',
  '.rsrrrrR.',
  '.rrrsrRR.',
  '..rrrRR..',
  '...rRR...',
];
const WING_UP = ['w.....', 'ww....', 'www...', 'wwwww.', '.wwwww', '...ww.'];
const WING_DOWN = ['...ww.', '.wwwww', 'wwwww.', 'www...', 'ww....', 'w.....'];

function sprite(rows: string[], colors: Record<string, string>, outline?: string): HTMLCanvasElement {
  const pad = outline ? 1 : 0;
  const c = document.createElement('canvas');
  c.width = rows[0].length + pad * 2;
  c.height = rows.length + pad * 2;
  const g = c.getContext('2d')!;
  const solid = (x: number, y: number) => (rows[y]?.[x] ?? '.') !== '.';
  if (outline) {
    g.fillStyle = outline;
    for (let y = -1; y <= rows.length; y++)
      for (let x = -1; x <= rows[0].length; x++)
        if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) g.fillRect(x + pad, y + pad, 1, 1);
  }
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    g.fillStyle = colors[ch] ?? colors.default;
    g.fillRect(x + pad, y + pad, 1, 1);
  }));
  return c;
}

/** a cheap repeatable noise in 0…1 */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export default function summit(_colors: string[]): Effect {
  let w = 0, h = 0;
  let P = 4; // screen pixels per art pixel
  let lw = 0, lh = 0;
  let lo: HTMLCanvasElement | null = null; // the low-res frame, scaled up at the end
  let back: HTMLCanvasElement | null = null; // sky, ranges, mountain (still)
  let cloudsBack: HTMLCanvasElement | null = null, cloudsFront: HTMLCanvasElement | null = null;
  let cx = 0, ty = 0; // peak position (art pixels)
  let cove = { x: 0, y: 0 };
  let ledges: { x: number; y: number }[] = [];
  let edgeL: number[] = [], edgeR: number[] = []; // the mountain's half-widths per row (from ty down)
  let mountain: HTMLCanvasElement | null = null; // drawn over the berries hiding behind it
  // a big gust now and then: everything that can blow, blows (flag, snow, clouds, berries, streaks of wind)
  let storm = 0, stormT = 0, nextStorm = rand(12, 22), cloudB = 0, cloudF = 0;
  let windLines: { x: number; y: number; len: number; v: number; ph: number }[] = [];
  let snow: { x: number; y: number; v: number; a: number }[] = [];
  // gusts build up and die down smoothly: target → g1 → gust (two easing stages make an S-curve)
  let wind = 0.5, gust = 0, g1 = 0, gustTarget = 0, gustEnds = 0, nextGust = rand(4, 8), flagPhase = 0;
  // the shadow twin is a visitor: it shows up now and then, stays a while, and leaves
  const twin = { on: false, alpha: 0, until: 0, next: rand(6, 12), x: 0, y: 0 };
  type Berry = { x: number; y: number; got: boolean; wings: boolean; seed: number; hide: 'mountain' | 'clouds' | 'none' };
  let berries: Berry[] = [];
  let golden = { x: 0, y: 0, on: false, got: false };
  let bits: Bit[] = [];
  // click rings, popping out in chunky pixels
  let bursts: { x: number; y: number; life: number; c: string }[] = [];
  // a click is a dash: shards burst out red (Madeline's hair), turn blue as they slow (her hair after a dash),
  // then drift up and fade like embers; a few white stars twinkle among them
  let dashBits: { x: number; y: number; vx: number; vy: number; age: number; max: number; star: boolean; ph: number }[] = [];
  let pops: { x: number; y: number; text: string; life: number }[] = [];
  let sparks: { x: number; y: number; vy: number; life: number }[] = [];
  const trail: { x: number; y: number; t: number }[] = [];
  const DELAY = 0.9;
  let placeTimer = 0;

  // colours after the dark twin: vivid magenta hair, deep violet jacket, hot orange eyes (saturated, not pastel)
  // the twin copies your cursor: the macOS arrow on a Mac (fuller, thicker rim), the Windows one elsewhere
  const mac = /Mac/.test(navigator.platform || navigator.userAgent) && !/iPhone|iPad/.test(navigator.userAgent);
  const CUR = mac
    ? { path: new Path2D('M1 1v16.5l4-3.9 2.7 6.2 2.6-1.1-2.7-6.1h5.6z'), rim: 1.6, eyes: [[2.6, 7.2], [5.2, 9.2]], hair: [3, 6] }
    : { path: new Path2D('M1 1v15l3.6-3.4 2.5 5.6 2-.9-2.5-5.5h5z'), rim: 1.2, eyes: [[2.4, 6.6], [4.8, 8.4]], hair: [3, 5.5] };
  const HAIR = ['#ff3db4', '#e81f9c', '#c81288', '#a00c72'];
  const berry = sprite(BERRY, { g: '#5fd36e', G: '#2f9a4c', d: '#3f7a2e', r: '#e8344a', R: '#a81d3c', h: '#ff8a96', s: '#ffd9a0' }, '#4a0d2a');
  const berryGold = sprite(BERRY, { g: '#fff1a8', G: '#e8c860', d: '#c09a3a', r: '#ffc93a', R: '#d9902a', h: '#fff6c8', s: '#fffbe0' }, '#7a4a00');
  const wingUp = sprite(WING_UP, { default: '#ffffff' });
  const wingDown = sprite(WING_DOWN, { default: '#ffffff' });

  // ---------- the still picture ----------

  function paintSky(g: CanvasRenderingContext2D) {
    // banded gradient with a dithered seam between bands, like a pixel-art sky
    const bands = ['#1b1236', '#271a4a', '#36225e', '#4a2a70', '#62317f', '#7d3a8b', '#9a4596', '#b8549f', '#d468a8', '#e783b3', '#f2a2c0'];
    const horizon = lh * 0.98; // pinks low down, so the headline sits on violet
    for (let y = 0; y < lh; y++) {
      const f = clamp(y / horizon, 0, 0.999) * (bands.length - 1);
      const i = Math.floor(f), frac = f - i;
      for (let x = 0; x < lw; x++) {
        const d = ((x + y * 2) % 4) / 4; // ordered dither near the seam
        g.fillStyle = bands[Math.min(bands.length - 1, frac > 0.75 + d * 0.25 ? i + 1 : i)];
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  function streak(g: CanvasRenderingContext2D, x: number, y: number, len: number, hi: string, mid: string, lo: string) {
    // a long thin cloud: light top, darker underside
    for (let i = 0; i < len; i++) {
      const e = Math.sin((i / len) * Math.PI);
      const th = Math.max(1, Math.round(e * 4 + hash(x + i) * 1.5));
      g.fillStyle = hi;
      g.fillRect(x + i, y - Math.round(th / 2), 1, 1);
      g.fillStyle = mid;
      g.fillRect(x + i, y - Math.round(th / 2) + 1, 1, Math.max(1, th - 1));
      g.fillStyle = lo;
      g.fillRect(x + i, y + Math.round(th / 2), 1, 1);
    }
  }

  function range(g: CanvasRenderingContext2D, base: number, amp: number, col: string, snowCol: string, seed: number) {
    // far jagged ranges with snowy tips
    for (let x = 0; x < lw; x++) {
      const n = Math.abs(Math.sin(x * 0.05 + seed)) * 0.6 + Math.abs(Math.sin(x * 0.13 + seed * 3)) * 0.4;
      const top = Math.round(base - n * amp);
      g.fillStyle = col;
      g.fillRect(x, top, 1, lh - top);
      if (n > 0.72) {
        g.fillStyle = snowCol;
        g.fillRect(x, top, 1, Math.round((n - 0.72) * 10) + 1);
      }
    }
  }

  function paintMountain(g: CanvasRenderingContext2D) {
    const ROCK = '#3d2a5c', DARK = '#2b1d45', LIGHT = '#5a4180', CRACK = '#24183b';
    const SNOW = '#f6efff', SNOW_SH = '#cbb6ea';
    // the mountain's left/right extent per row (from the centre), with shelves now and then
    const L: number[] = [], R: number[] = [];
    edgeL = L;
    edgeR = R;
    let l = 10, r = 10;
    ledges = [];
    for (let y = ty; y < lh; y++) {
      const d = y - ty;
      const target = 10 + d * 0.62;
      const prevL = l, prevR = r;
      if (d > 14 && hash(y * 3.1) < 0.07) l += 3 + Math.floor(hash(y) * 3); // a shelf
      else l += clamp(Math.round(target - l + (hash(y * 1.7) - 0.5) * 3), 0, 2);
      if (d > 14 && hash(y * 5.3) < 0.07) r += 3 + Math.floor(hash(y * 2) * 3);
      else r += clamp(Math.round(target - r + (hash(y * 2.9) - 0.5) * 3), 0, 2);
      L.push(l);
      R.push(r);
      if (l - prevL >= 3 && y < lh * 0.68) ledges.push({ x: cx - l + 2, y: y - 1 });
      if (r - prevR >= 3 && y < lh * 0.68) ledges.push({ x: cx + r - 2, y: y - 1 });
    }
    // faceted rock: a main ridge runs from the summit down and to the right; the faces left of it are in shade,
    // the right of it catches the sunset. Side ridges split off it, each with a lit edge and a shaded flank.
    const ridge = (y: number) => cx + Math.round((y - ty) * 0.22 + Math.sin((y - ty) * 0.09) * 3);
    const spurs = [0.25, 0.42, 0.6, 0.78].map((f, i) => ({ y0: ty + Math.round((lh - ty) * f * 0.8), dir: i % 2 ? 1 : -1 }));
    for (let y = ty; y < lh; y++) {
      const i = y - ty, x0 = cx - L[i], x1 = cx + R[i], rx = ridge(y);
      for (let x = x0; x < x1; x++) {
        let tone: string;
        if (x < rx) {
          const d = rx - x;
          tone = d < 2 ? ROCK : d > (x1 - x0) * 0.42 ? CRACK : DARK;
        } else {
          const d = x - rx;
          tone = d < 2 ? '#7d62b4' : d < 5 ? LIGHT : ROCK;
        }
        // side spurs: a diagonal edge with light above and shade below
        for (const sp of spurs) {
          const along = sp.dir > 0 ? x - rx : rx - x;
          if (along < 0) continue;
          const ey = sp.y0 + along * 0.55;
          if (y >= ey && y < ey + 1) tone = sp.dir > 0 ? LIGHT : ROCK;
          else if (y > ey && y < ey + 3 && x > rx) tone = DARK;
        }
        // a few pale rocks and dither speckle so it isn't flat
        if (hash(x * 13.1 + y * 7.7) < 0.025) tone = x < rx ? ROCK : '#6b4f96';
        g.fillStyle = tone;
        g.fillRect(x, y, 1, 1);
      }
      g.fillStyle = LIGHT;
      g.fillRect(x1 - 2, y, 2, 1);
      // fresh snow on every shelf
      g.fillStyle = SNOW;
      if (i > 0 && L[i] > L[i - 1]) g.fillRect(x0, y, L[i] - L[i - 1] + 1, 1);
      if (i > 0 && R[i] > R[i - 1]) g.fillRect(cx + R[i - 1] - 1, y, R[i] - R[i - 1] + 1, 1);
    }
    // snow lying in the gullies under each spur, thinning out downhill
    for (const sp of spurs) {
      for (let a = 2; a < 30; a++) {
        const x = sp.dir > 0 ? ridge(sp.y0) + a : ridge(sp.y0) - a, y = Math.round(sp.y0 + a * 0.55) + 1;
        const ii = y - ty;
        if (ii < 0 || ii >= L.length || x <= cx - L[ii] + 1 || x >= cx + R[ii] - 2) break;
        if (hash(a * 3.3 + sp.y0) < 0.75 - a * 0.02) {
          g.fillStyle = a < 12 ? SNOW : SNOW_SH;
          g.fillRect(x, y, 1, hash(a + sp.y0) < 0.3 ? 2 : 1);
        }
      }
    }
    // dark pines on the lower slopes
    const pine = (px: number, py: number, hgt: number) => {
      for (let j = 0; j < hgt; j++) {
        const half = Math.floor((j / hgt) * (hgt * 0.36)) - (j % 3 === 0 ? 1 : 0);
        g.fillStyle = '#1a1030';
        g.fillRect(px - Math.max(0, half), py - hgt + j, Math.max(1, half * 2 + 1), 1);
        if (j % 3 === 1 && half > 0) {
          g.fillStyle = SNOW_SH;
          g.fillRect(px - half, py - hgt + j, 1, 1);
        }
      }
      g.fillStyle = '#1a1030';
      g.fillRect(px, py, 1, 2);
    };
    for (let n = 0; n < 14; n++) {
      const y = Math.round(lh * 0.6 + hash(n * 4.1) * lh * 0.22), ii = y - ty;
      if (ii < 0 || ii >= L.length) continue;
      const side = hash(n * 9.7) < 0.5 ? -1 : 1;
      const x = side < 0 ? cx - L[ii] + 2 + Math.floor(hash(n * 2.2) * 8) : cx + R[ii] - 3 - Math.floor(hash(n * 2.2) * 8);
      pine(x, y, 6 + Math.floor(hash(n * 5.5) * 5));
    }
    // cracks
    g.fillStyle = CRACK;
    for (let k = 0; k < 22; k++) {
      let x = cx + Math.round((hash(k * 9.1) - 0.5) * 60), y = ty + 22 + Math.round(hash(k * 4.7) * (lh * 0.5));
      for (let s = 0; s < 6; s++) {
        const i = y - ty;
        if (i >= 0 && i < L.length && x > cx - L[i] + 1 && x < cx + R[i] - 2) g.fillRect(x, y, 1, 1);
        y += 1;
        x += hash(k * 31 + s) < 0.5 ? -1 : 1;
      }
    }
    // ruins under the snow: an old brick wall with an arched doorway
    const rw = 9, rt = ty + 4, rb = ty + 18;
    for (let y = rt; y < rb; y++) {
      for (let x = cx - rw; x <= cx + rw; x++) {
        const row = Math.floor((y - rt) / 3), mortar = (y - rt) % 3 === 2 || (x + (row % 2) * 2) % 4 === 0;
        g.fillStyle = mortar ? '#2a1d42' : (x < cx - 3 ? '#3a2a58' : '#46336a');
        g.fillRect(x, y, 1, 1);
      }
    }
    g.fillStyle = '#140b22';
    g.fillRect(cx - 2, rb - 7, 5, 7);
    g.fillRect(cx - 1, rb - 8, 3, 1);
    // the snow cap: a heap on top, drips down the sides
    for (let x = cx - 13; x <= cx + 13; x++) {
      const e = 1 - Math.abs(x - cx) / 14;
      const top = ty - Math.round(e * 5 + hash(x * 1.3) * 1.2);
      const depth = 5 + Math.round(hash(x * 2.1) * 4) + (hash(x * 7.7) < 0.25 ? 3 : 0);
      g.fillStyle = SNOW;
      g.fillRect(x, top, 1, depth + (ty - top));
      g.fillStyle = SNOW_SH;
      g.fillRect(x, top + depth + (ty - top) - 1, 1, 1);
      if (x < cx - 5) g.fillRect(x, top + 2, 1, depth + (ty - top) - 3);
    }
    // snow along the bottom of the ruin wall
    g.fillStyle = SNOW;
    for (let x = cx - rw - 1; x <= cx + rw + 1; x++) g.fillRect(x, rb, 1, hash(x * 3.3) < 0.6 ? 2 : 1);
    // the cove: a dark hollow in the right side of the face, with a snowy lip
    const ci = Math.round((lh * 0.66 - ty) * 0.48);
    cove = { x: cx + Math.round(R[ci] * 0.38), y: ty + ci };
    for (let y = -7; y <= 3; y++) {
      for (let x = -11; x <= 11; x++) {
        const e = (x * x) / 121 + (y * y) / (y < 0 ? 49 : 9);
        if (e > 1) continue;
        g.fillStyle = e > 0.7 ? '#221636' : '#150c25';
        g.fillRect(cove.x + x, cove.y + y, 1, 1);
      }
    }
    g.fillStyle = SNOW;
    g.fillRect(cove.x - 13, cove.y + 3, 27, 1);
    g.fillStyle = SNOW_SH;
    g.fillRect(cove.x - 12, cove.y + 4, 25, 1);
    // logs for the fire
    g.fillStyle = '#5a2e2e';
    g.fillRect(cove.x - 3, cove.y + 2, 7, 1);
    g.fillStyle = '#7a3e34';
    g.fillRect(cove.x - 2, cove.y + 1, 5, 1);
  }

  function paintClouds(width: number, height: number, cols: [string, string, string], seed: number, size: number): HTMLCanvasElement {
    // a strip of puffy clouds that tiles left-to-right (twice the screen wide, wrapped)
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const g = c.getContext('2d')!;
    const puffs: { x: number; y: number; r: number }[] = [];
    for (let x = 0; x < width; x += size * 0.7) {
      puffs.push({ x, y: height * 0.55 + (hash(x * 0.37 + seed) - 0.5) * height * 0.35, r: size * (0.6 + hash(x * 0.71 + seed) * 0.7) });
    }
    const circle = (x: number, y: number, r: number) => {
      // also drawn one strip-width over on each side, so the strip wraps seamlessly
      for (const ox of [0, -width, width]) pixelDisc(g, x + ox, y, r);
    };
    g.fillStyle = cols[2];
    for (const p of puffs) circle(p.x, p.y + 2, p.r);
    g.fillRect(0, Math.round(height * 0.62), width, height);
    g.fillStyle = cols[1];
    for (const p of puffs) circle(p.x, p.y, p.r * 0.94);
    g.fillRect(0, Math.round(height * 0.7), width, height);
    g.fillStyle = cols[0];
    for (const p of puffs) circle(p.x - p.r * 0.2, p.y - p.r * 0.25, p.r * 0.55);
    // a thin bright rim along the very tops, where the low sun catches them
    g.globalCompositeOperation = 'source-atop';
    const top = new Array<number>(width).fill(height);
    for (const p of puffs) for (let x = -p.r; x <= p.r; x++) {
      const at = ((Math.round(p.x + x) % width) + width) % width;
      top[at] = Math.min(top[at], Math.round(p.y - Math.sqrt(Math.max(0, p.r * p.r * 0.88 - x * x))));
    }
    g.fillStyle = 'rgba(255,240,236,.5)';
    top.forEach((y, x) => g.fillRect(x, y, 1, 1));
    g.globalCompositeOperation = 'source-over';
    // every shape above is hard-edged (pixelDisc, whole-pixel rects), so it stays pixel art when scaled up
    return c;
  }

  function paintBack() {
    back = document.createElement('canvas');
    back.width = lw;
    back.height = lh;
    const g = back.getContext('2d')!;
    paintSky(g);
    // stars in the indigo top
    for (let i = 0; i < lw * 0.25; i++) {
      g.fillStyle = `rgba(255,235,250,${rand(0.3, 0.9)})`;
      g.fillRect(Math.floor(rand(0, lw)), Math.floor(rand(0, lh * 0.3)), 1, 1);
    }
    // streaky clouds across the sky
    for (let i = 0; i < 9; i++) {
      const y = Math.round(lh * (0.18 + i * 0.06) + rand(-3, 3));
      const high = i < 6;
      streak(g, Math.round(rand(-40, lw - 30)), y, Math.round(rand(50, 130)),
        high ? '#7d4f9e' : '#d48ab8', high ? '#5c3784' : '#b0629c', high ? '#43276a' : '#87437f');
    }
    // a big low sun behind the far ranges, in dithered rings
    const sunX = Math.round(lw * 0.86), sunY = Math.round(lh * 0.66), sunR = Math.round(lh * 0.1);
    // its glow, spreading through the haze in dithered rings
    for (let y = -sunR * 4; y < sunR * 3; y++) for (let x = -sunR * 5; x < sunR * 5; x++) {
      const v = 1 - Math.hypot(x / 1.4, y) / (sunR * 3.4), d = ((x + y * 2) & 3) / 4;
      if (v > 0 && v * 1.5 > d + 0.2) (g.fillStyle = 'rgba(255,170,175,.22)'), g.fillRect(sunX + x, sunY + y, 1, 1);
    }
    const rings = ['#ffe6d6', '#ffcdc4', '#ffb1b8'];
    for (let y = -sunR - 4; y <= sunR + 4; y++)
      for (let x = -sunR - 4; x <= sunR + 4; x++) {
        const d = Math.hypot(x, y);
        if (d <= sunR) {
          g.fillStyle = rings[Math.min(2, Math.floor((y + sunR) / (sunR * 0.8)))];
          g.fillRect(sunX + x, sunY + y, 1, 1);
        } else if (d <= sunR + 4 && (x + y) % 2 === 0) {
          g.fillStyle = '#f2a2c0';
          g.fillRect(sunX + x, sunY + y, 1, 1);
        }
      }
    // a stripe or two of cloud across it
    g.fillStyle = '#e783b3';
    g.fillRect(sunX - sunR, sunY - Math.round(sunR * 0.2), sunR * 2, 1);
    g.fillRect(sunX - sunR + 3, sunY + Math.round(sunR * 0.25), sunR * 2 - 6, 2);
    range(g, lh * 0.72, lh * 0.12, '#b27aae', '#f2d2ea', 1.7);
    range(g, lh * 0.78, lh * 0.08, '#94629f', '#e7bfe0', 4.2);
    mountain = document.createElement('canvas');
    mountain.width = lw;
    mountain.height = lh;
    paintMountain(mountain.getContext('2d')!);
    // clouds round the mountain's foot: a slower layer behind, a brighter one in front
    // (dusky pinks, not white: buttons and fields sit on top of them)
    cloudsBack = paintClouds(lw * 2, Math.round(lh * 0.3), ['#d9a3cc', '#b47ab0', '#84508f'], 3, lh * 0.07);
    cloudsFront = paintClouds(lw * 2, Math.round(lh * 0.24), ['#efbcd9', '#d08fbd', '#9c5e9c'], 9, lh * 0.09);
  }

  // ---------- strawberries: only where the page doesn't cover them ----------

  const covered = (x: number, y: number) => pageCovers(x, y, w, h);

  function placeBerries() {
    // Hidden ones: peeking out from behind the mountain's sides (drawn before the mountain, so only the edge
    // and a flapping wing show), or bobbing in the cloud sea (between the two cloud layers, so the front
    // clouds drift over them). A ledge or the open sky only if there's no room for hidden ones.
    type Spot = { x: number; y: number; wings: boolean; hide: Berry['hide'] };
    const hidden: Spot[] = [];
    for (let i = 4; i < edgeL.length; i += 3) {
      const y = ty + i;
      if (y > lh * 0.7) break;
      hidden.push({ x: (cx - edgeL[i] + 1) * P, y: y * P, wings: true, hide: 'mountain' });
      hidden.push({ x: (cx + edgeR[i] - 1) * P, y: y * P, wings: true, hide: 'mountain' });
    }
    const cloudTop = cloudsFront ? lh - cloudsFront.height + 2 : lh * 0.8;
    for (let i = 0; i < 40; i++) hidden.push({ x: rand(0.05, 0.95) * w, y: (cloudTop + rand(4, 13)) * P, wings: false, hide: 'clouds' });
    const open: Spot[] = [
      ...ledges.map((l) => ({ x: l.x * P, y: (l.y - 4) * P, wings: false, hide: 'none' as const })),
      ...Array.from({ length: 80 }, () => ({ x: rand(0.04, 0.96) * w, y: rand(0.1, 0.7) * h, wings: true, hide: 'none' as const })),
    ];
    // not under the page, the flag or the campfire
    const ok = (s: Spot) => !covered(s.x, s.y) && Math.hypot(s.x - (cx + 6) * P, s.y - (ty - 10) * P) > 16 * P && Math.hypot(s.x - cove.x * P, s.y - cove.y * P) > 12 * P;
    const shuffle = <T,>(a: T[]) => a.map((v) => [Math.random(), v] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
    const pool = [...shuffle(hidden.filter(ok)), ...shuffle(open.filter(ok))];
    const out: Berry[] = [];
    // one always sits at the left end of the snowy ledge in front of the ruin, above the campfire (clear of the save point)
    const perch = { x: (cx - 8) * P, y: (ty + 18 - 4) * P };
    if (!covered(perch.x, perch.y)) out.push({ ...perch, wings: false, hide: 'none', got: false, seed: rand(0, 10) });
    for (const gap of [0.16, 0.08, 0]) {
      for (const s of pool) {
        if (out.length >= 5) break;
        if (s.hide === 'clouds' && out.some((o) => o.hide === 'clouds')) continue; // one in the cloud sea at most
        if (out.every((o) => Math.hypot(o.x - s.x, o.y - s.y) > Math.min(w, h) * gap && (o.x !== s.x || o.y !== s.y))) out.push({ ...s, got: false, seed: rand(0, 10) });
      }
    }
    berries = out;
    golden = { x: (cx - 8) * P, y: (ty - 14) * P, on: false, got: false };
    if (covered(golden.x, golden.y)) golden = { x: cove.x * P, y: (cove.y - 12) * P, on: false, got: false };
  }

  // ---------- drawing helpers (art pixels) ----------

  const flag = (g: CanvasRenderingContext2D, t: number) => {
    const fx = cx + 1, fy = ty - 6;
    g.fillStyle = '#e8d8f0';
    g.fillRect(fx, fy - 14, 1, 14);
    // the phase advances by the current speed each frame (never t × speed, which jumps when the speed changes)
    const amp = 1.1 + gust * 0.9 - storm * 0.6; // a hard wind pulls it out straight, rippling fast
    for (let i = 0; i < 10; i++) {
      const wave = Math.round(Math.sin(flagPhase - i * 0.8) * (i / 9) * amp);
      g.fillStyle = '#e0344c';
      g.fillRect(fx + 1 + i, fy - 14 + wave, 1, 5);
      g.fillStyle = '#a01f3c';
      g.fillRect(fx + 1 + i, fy - 10 + wave, 1, 1);
    }
  };

  const fire = (g: CanvasRenderingContext2D, t: number) => {
    // warm light on the cove walls, then flames and a few sparks
    const flick = 0.75 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.1;
    const glow = g.createRadialGradient(cove.x, cove.y, 1, cove.x, cove.y, 12);
    glow.addColorStop(0, `rgba(255,150,70,${0.55 * flick})`);
    glow.addColorStop(1, 'rgba(255,120,60,0)');
    g.fillStyle = glow;
    g.fillRect(cove.x - 12, cove.y - 9, 24, 13);
    for (let i = -1; i <= 1; i++) {
      const hgt = 2 + Math.round((Math.sin(t * 11 + i * 2.1) + 1) * 1.2 + (i === 0 ? 1 : 0));
      g.fillStyle = '#ff7a3a';
      g.fillRect(cove.x + i, cove.y + 1 - hgt, 1, hgt);
      g.fillStyle = '#ffd26a';
      g.fillRect(cove.x + i, cove.y + 1 - Math.max(1, hgt - 2), 1, Math.max(1, hgt - 2));
    }
    if (Math.random() < 0.035) sparks.push({ x: cove.x + rand(-1, 1), y: cove.y - 3, vy: rand(4, 8), life: 1 });
    sparks = sparks.filter((s) => (s.life -= 0.02) > 0 && s.y > cove.y - 9);
    g.fillStyle = '#ffb35a';
    for (const s of sparks) {
      s.y -= s.vy * 0.016;
      s.x += Math.sin(s.life * 9) * 0.1;
      g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
  };

  const drawBerry = (g: CanvasRenderingContext2D, b: { x: number; y: number }, wings: boolean, gold: boolean, t: number, seed: number) => {
    const bob = Math.round(Math.sin(t * (wings ? 1.5 : 1.1) + seed) * (wings ? 2 : 1)); // a slow, lazy bob
    const x = Math.round(b.x / P) - 5 + Math.round(storm * 3 * Math.sin(t * 9 + seed)), y = Math.round(b.y / P) - 6 + bob;
    if (gold) {
      if (Math.sin(t * 5) > 0.6) {
        g.fillStyle = '#fffbe0';
        g.fillRect(x - 2 + Math.round(hash(Math.floor(t * 3)) * 10), y - 2 + Math.round(hash(Math.floor(t * 3) + 1) * 10), 1, 1);
      }
    }
    if (wings) {
      const wing = Math.sin(t * 8 + seed) > 0 ? wingUp : wingDown;
      g.drawImage(wing, x - 5, y + 2);
      g.save();
      g.scale(-1, 1);
      g.drawImage(wing, -(x + berry.width + 5), y + 2);
      g.restore();
    }
    g.drawImage(gold ? berryGold : berry, x, y);
  };

  const at = (tt: number) => {
    let best = trail[0];
    for (const p of trail) {
      if (p.t > tt) break;
      best = p;
    }
    return best;
  };

  return {
    maxDpr: 1,
    resize(nw, nh) {
      w = nw;
      h = nh;
      P = artPixel('summit', w, h);
      lw = Math.ceil(w / P);
      lh = Math.ceil(h / P);
      lo = document.createElement('canvas');
      lo.width = lw;
      lo.height = lh;
      // the peak sits between the headline and the save point on wide screens, right of centre on phones
      cx = Math.round(lw * (w > h ? 0.585 : 0.74));
      ty = Math.round(lh * (w > h ? 0.25 : 0.38));
      paintBack();
      snow = Array.from({ length: Math.round((lw * lh) / 380) }, () => ({ x: rand(0, lw), y: rand(0, lh), v: rand(0.5, 1.2), a: rand(0.3, 0.75) }));
      placeBerries();
      // the page may still be laying out (fonts, the save point): look again in a moment
      clearTimeout(placeTimer);
      placeTimer = window.setTimeout(placeBerries, 1500);
    },
    click(x, y) {
      // catch your own shadow (it follows where your cursor was a moment ago): it vanishes in a puff
      if (twin.on && Math.hypot(x - (twin.x + 6), y - (twin.y + 10)) < 24) {
        twin.until = 0;
        badgeEvent('shadow-boxing');
      }
      bursts.push({ x, y, life: 1, c: '#ffffff' });
      const n = 26;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.25, 0.25), sp = rand(140, 640);
        dashBits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, max: rand(1.1, 1.8), star: false, ph: rand(0, 9) });
      }
      for (let i = 0; i < 5; i++) {
        const a = rand(0, Math.PI * 2), sp = rand(60, 180);
        dashBits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, age: 0, max: rand(1.4, 2.2), star: true, ph: rand(0, 9) });
      }
      const reach = 9 * P;
      for (const b of berries) {
        if (!b.got && Math.hypot(b.x - x, b.y - y) < reach) {
          b.got = true;
          const n = berries.filter((q) => q.got).length;
          pops.push({ x: b.x, y: b.y - 20, text: n === berries.length ? `${n}/${n} ✦` : `${n}/${berries.length}`, life: 1 });
          for (let i = 0; i < 12; i++) bits.push(bit({ x: b.x / P, y: b.y / P, vx: rand(-0.8, 0.8), vy: rand(-0.9, 0.2), decay: rand(0.02, 0.035), r: 1, c: '#ff6a7a' }));
          if (n === berries.length) golden.on = true;
        }
      }
      if (golden.on && !golden.got && Math.hypot(golden.x - x, golden.y - y) < reach * 1.2) {
        golden.got = true;
        pops.push({ x: golden.x, y: golden.y - 22, text: 'Golden!', life: 1.4 });
        for (let i = 0; i < 30; i++) bits.push(bit({ x: golden.x / P, y: golden.y / P, vx: rand(-1, 1), vy: rand(-1, 0.4), decay: rand(0.01, 0.02), r: 1, c: '#ffd76a' }));
        badgeEvent('golden-berry');
        setTimeout(placeBerries, 20000); // a fresh set later
      }
    },
    frame({ ctx, t, dt, mouse: m, home }) {
      if (!lo || !back || !cloudsBack || !cloudsFront) return;
      const g = lo.getContext('2d')!;
      g.drawImage(back, 0, 0);
      for (const b of berries) if (home && !b.got && b.hide === 'mountain') drawBerry(g, b, b.wings, false, t, b.seed);
      g.drawImage(mountain!, 0, 0);
      flag(g, t);
      fire(g, t);

      // the big gust: comes in hard, holds a moment, dies away
      nextStorm -= dt;
      if (nextStorm <= 0 && !stormT) {
        stormT = 3.2;
        nextStorm = rand(25, 45);
        windLines = Array.from({ length: Math.round(lh / 9) }, () => ({ x: rand(-lw, 0), y: rand(0, lh), len: rand(14, 40), v: rand(220, 380), ph: rand(0, 9) }));
      }
      if (stormT > 0) stormT = Math.max(0, stormT - dt);
      const want = stormT > 0 ? Math.min(1, (3.2 - stormT) * 4, stormT * 1.5) : 0;
      storm += (want - storm) * (1 - Math.exp(-dt * 6));

      // wind: a steady breeze, gusts now and then, and the cursor stirs it
      nextGust -= dt;
      if (nextGust <= 0) {
        gustTarget = 1;
        gustEnds = t + rand(2.5, 4.5);
        nextGust = rand(8, 14);
      }
      if (gustTarget && t > gustEnds) gustTarget = 0;
      g1 += (gustTarget - g1) * (1 - Math.exp(-dt * 1.1));
      gust += (g1 - gust) * (1 - Math.exp(-dt * 1.4));
      wind += ((0.5 + gust * 2.4 + storm * 9 + (m.active ? m.vx * 0.04 : 0)) - wind) * (1 - Math.exp(-dt * 2));
      flagPhase += dt * (5 + gust * 4 + storm * 14);

      for (const b of berries) if (home && !b.got && b.hide === 'none') drawBerry(g, b, b.wings, false, t, b.seed);
      if (home && golden.on && !golden.got) drawBerry(g, golden, true, true, t, 0);

      // clouds drift round the foot of the mountain (and race along in the gust)
      cloudB += dt * (1.6 + storm * 30);
      cloudF += dt * (3.2 + storm * 55);
      const ob = -(cloudB % (cloudsBack.width / 2)), of = -(cloudF % (cloudsFront.width / 2));
      g.drawImage(cloudsBack, Math.round(ob), lh - cloudsBack.height - Math.round(lh * 0.1));
      for (const b of berries) if (home && !b.got && b.hide === 'clouds') drawBerry(g, b, b.wings, false, t, b.seed);
      g.drawImage(cloudsFront, Math.round(of), lh - cloudsFront.height + 2);

      // snow, blowing sideways
      for (const f of snow) {
        f.x += wind * f.v * 0.32;
        f.y += f.v * 0.14 + Math.sin(t + f.x * 0.05) * 0.03;
        if (f.x > lw + 2) f.x -= lw + 4;
        if (f.x < -2) f.x += lw + 4;
        if (f.y > lh + 2) f.y = -2;
        g.fillStyle = `rgba(255,245,252,${f.a})`;
        g.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
      }
      if (gust > 0.25) {
        g.fillStyle = `rgba(255,235,248,${gust * 0.2})`;
        for (let i = 0; i < 3; i++) {
          const y = Math.round((lh * (0.15 + i * 0.15) + t * 6) % lh), x = Math.round(((t * 160 * (1 + i * 0.15)) % (lw + 100)) - 50);
          g.fillRect(x, y, 26, 1);
        }
      }
      bits = stepBits(bits, 0.02, 0.96);
      for (const b of bits) {
        g.globalAlpha = clamp(b.life, 0, 1);
        g.fillStyle = b.c;
        g.fillRect(Math.round(b.x), Math.round(b.y), 1, 1);
      }
      g.globalAlpha = 1;

      // scale the art up with hard edges
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(lo, 0, 0, lw * P, lh * P);
      // the golden berry shines (a soft glow at full resolution, not a box)
      if (home && golden.on && !golden.got) {
        const bob = Math.round(Math.sin(t * 1.5) * 2) * P;
        drawGlow(ctx, golden.x, golden.y + bob, 5 * P, '#ffd76a', 0.35 + Math.sin(t * 3) * 0.12);
        drawGlow(ctx, golden.x, golden.y + bob, 2 * P, '#fff6c8', 0.3);
      }
      // the gust: long pale streaks of wind racing across
      if (storm > 0.02) {
        ctx.fillStyle = '#ffeefa';
        for (const l of windLines) {
          l.x += l.v * dt * (0.4 + storm);
          if (l.x > lw + 10) l.x = -l.len - rand(0, lw * 0.5);
          const y = l.y + Math.sin(l.x * 0.05 + l.ph) * 2;
          ctx.globalAlpha = storm * 0.6;
          ctx.fillRect(Math.round(l.x) * P, Math.round(y) * P, Math.round(l.len) * P, Math.max(2, Math.round(P * 0.7)));
        }
        ctx.globalAlpha = 1;
      }

      // the shadow cursor, drawn at full resolution like a real one
      const s = Math.max(3, Math.round(P * 0.75));
      if (m.active) {
        const last = trail[trail.length - 1];
        if (!last || last.x !== m.x || last.y !== m.y || t - last.t > 0.05) trail.push({ x: m.x, y: m.y, t });
      }
      while (trail.length && trail[0].t < t - DELAY - 0.6) trail.shift();
      // the twin's visits: arrives with a puff, stays 8–14 s, leaves with a puff, comes back much later
      const ready = m.active && trail.length > 2 && trail[0].t < t - DELAY;
      const puff = () => {
        for (let i = 0; i < 18; i++) bits.push(bit({ x: twin.x / P + 2, y: twin.y / P + 3, vx: rand(-0.6, 0.6), vy: rand(-0.6, 0.3), decay: rand(0.02, 0.04), r: 1, c: HAIR[i % HAIR.length] }));
      };
      if (!twin.on && ready && t > twin.next) {
        twin.on = true;
        twin.until = t + rand(8, 14);
        const p = at(t - DELAY);
        if (p) (twin.x = p.x), (twin.y = p.y), puff();
      }
      if (twin.on && (t > twin.until || !m.active)) {
        twin.on = false;
        twin.next = t + rand(30, 70);
        puff();
      }
      twin.alpha += ((twin.on ? 1 : 0) - twin.alpha) * (1 - Math.exp(-dt * (twin.on ? 4 : 9)));
      if (twin.alpha > 0.02 && trail.length > 2) {
        const p = at(t - DELAY);
        if (p) (twin.x = p.x), (twin.y = p.y);
        // hair streaming behind: a tapered ribbon along the path it just took, from the cursor's head
        const hx = CUR.hair[0] * 1.2, hy = CUR.hair[1] * 1.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        let prev = { x: twin.x + hx, y: twin.y + hy };
        for (let i = 1; i <= 8; i++) {
          const q = at(t - DELAY - i * 0.03);
          if (!q) break;
          const pt = { x: q.x + hx, y: q.y + hy + Math.sin(t * 9 + i) * i * 0.25 };
          ctx.globalAlpha = twin.alpha * 0.92; // one alpha for all: overlapping round ends would show as dots
          ctx.strokeStyle = HAIR[Math.min(HAIR.length - 1, Math.floor((i - 1) / 2))];
          ctx.lineWidth = Math.max(1, 6.5 - i * 0.7);
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
          prev = pt;
        }
        // the twin: your own system's arrow, in its colours (deep violet, a magenta rim, orange eyes)
        ctx.globalAlpha = twin.alpha;
        ctx.save();
        ctx.translate(Math.round(twin.x), Math.round(twin.y));
        ctx.scale(1.2, 1.2); // a real cursor's size
        ctx.shadowColor = 'rgba(255,61,180,.55)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = '#3a1670';
        ctx.fill(CUR.path);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#ff3db4';
        ctx.lineWidth = CUR.rim;
        ctx.stroke(CUR.path);
        ctx.fillStyle = '#ff7a1a';
        for (const [ex, ey] of CUR.eyes) ctx.fillRect(ex, ey, 1.6, 1.6);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      // the dash: a white diamond flash and a quick pixel shockwave…
      const snap = (v: number) => Math.round(v / s) * s;
      for (const b of bursts) {
        b.life -= dt * 2.6;
        const k = 1 - b.life;
        ctx.globalAlpha = clamp(b.life, 0, 1);
        ctx.fillStyle = b.c;
        // the flash: a pixel diamond that shrinks away
        const d = Math.round((1 - k) * 5);
        for (let i = -d; i <= d; i++) ctx.fillRect(snap(b.x) - (d - Math.abs(i)) * s, snap(b.y) + i * s, (2 * (d - Math.abs(i)) + 1) * s, s);
        // the shockwave ring
        const r = (3 + k * 14) * s, n = 20;
        ctx.fillStyle = '#9fe2ff';
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          ctx.fillRect(snap(b.x + Math.cos(a) * r) - s / 2, snap(b.y + Math.sin(a) * r) - s / 2, s, s);
        }
      }
      ctx.globalAlpha = 1;
      bursts = bursts.filter((b) => b.life > 0);
      // …and the shards: fast out, quick drag, then a slow drift upwards
      for (const p of dashBits) {
        p.age += dt;
        const drag = Math.pow(p.star ? 0.2 : 0.012, dt);
        p.vx *= drag;
        p.vy = p.vy * drag - dt * 30; // they float up once they've slowed
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const life = 1 - p.age / p.max;
        if (life <= 0) continue;
        const fade = Math.min(1, life * 2.5);
        if (p.star) {
          // a twinkling plus
          const tw = 0.5 + 0.5 * Math.sin(p.age * 14 + p.ph);
          ctx.globalAlpha = fade * tw;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(snap(p.x) - s, snap(p.y), s * 3, s);
          ctx.fillRect(snap(p.x), snap(p.y) - s, s, s * 3);
          continue;
        }
        // red → blue over the first half second (the hair colour after a dash)
        const m = clamp((p.age - 0.08) / 0.45, 0, 1);
        // (round the hue wheel through violet: a straight mix of red and blue passes through grey)
        const col = `hsl(${Math.round(352 - m * 152)},95%,${Math.round(60 + m * 8)}%)`;
        const big = p.ph > 6 && p.age < 0.5 ? 2 : 1; // a few chunkier shards
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > 60) {
          // a streak behind it while it's fast
          ctx.globalAlpha = fade * 0.45;
          ctx.fillStyle = col;
          for (let k = 1; k <= 3; k++) ctx.fillRect(snap(p.x - p.vx * 0.012 * k), snap(p.y - p.vy * 0.012 * k), s, s);
        }
        ctx.globalAlpha = fade * 0.18;
        ctx.fillStyle = col;
        ctx.fillRect(snap(p.x) - s * big, snap(p.y) - s * big, s * (big * 2 + 1), s * (big * 2 + 1)); // soft halo
        ctx.globalAlpha = fade;
        ctx.fillRect(snap(p.x) - (big - 1) * s, snap(p.y) - (big - 1) * s, s * (big * 2 - 1), s * (big * 2 - 1));
        if (p.age < 0.12) {
          // white-hot for an instant
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(snap(p.x), snap(p.y), s, s);
        }
      }
      ctx.globalAlpha = 1;
      dashBits = dashBits.filter((p) => p.age < p.max);
      ctx.font = `700 ${Math.round(clamp(P * 3.6, 13, 18))}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      for (const p of pops) {
        p.life -= dt * 0.8;
        ctx.globalAlpha = clamp(p.life, 0, 1);
        ctx.fillStyle = '#3a0d2a';
        ctx.fillText(p.text, p.x + 2, p.y - (1 - p.life) * 24 + 2);
        ctx.fillStyle = '#fff';
        ctx.fillText(p.text, p.x, p.y - (1 - p.life) * 24);
      }
      ctx.globalAlpha = 1;
      pops = pops.filter((p) => p.life > 0);
    },
  };
}
