/**
 * Frostfell: snowy northern peaks under an aurora (jade and bone on deep pine-black; a nod to a certain
 * dragon-haunted province, not a copy of it).
 * - a night sky with two moons (a big rosy one, a small pale one), stars, and a rippling aurora that bends
 *   away from the cursor
 * - three ranges of jagged snowy peaks, a dark near ridge with pines and an old stone watchtower, its torch
 *   flickering
 * - snow drifting on the wind; the cursor stirs it
 * - now and then a dragon crosses far off, wings beating slowly
 * - click to shout: a shockwave rolls out, blasting the snow back and rippling the aurora. Shout again quickly
 *   and the words build (FUS… RO… DAH!), the last one a real blast that shakes the view. Shout at the dragon and
 *   it's knocked off course and flees
 */
import { badgeEvent, bit, clamp, drawGlow, drawRing, drawStreak, rand, stepBits, type Bit, type Effect, spruce } from './kit';

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

const WORDS = ['FUS', 'RO', 'DAH!'];

export default function tundra(colors: string[]): Effect {
  const [jade = '#5ee0b4', bone = '#e3d3ad'] = colors;
  let w = 0, h = 0;
  let back: HTMLCanvasElement | null = null;
  let ranges: HTMLCanvasElement[] = [];
  let near: HTMLCanvasElement | null = null;
  let tower = { x: 0, y: 0, s: 1 };
  let ridgeNear: number[] = [];
  // the aurora is drawn small and scaled up soft: it's a glow, it doesn't need detail
  const AS = 4;
  let aur: HTMLCanvasElement | null = null;
  let push: number[] = [];
  let glowAt: number[] = []; // per aurora column: how much the cursor lights it up // per aurora column: how far the cursor has bent it
  let flakes: { x: number; y: number; vx: number; vy: number; r: number; a: number; z: number }[] = [];
  let shouts: { x: number; y: number; t0: number; power: number }[] = [];
  let words: { x: number; y: number; text: string; life: number; big: boolean }[] = [];
  let combo = 0, lastShout = -9;
  let shake = 0;
  let flare = 0;
  let dragon: { x: number; y: number; vx: number; vy: number; s: number; ph: number; hit: number } | null = null;
  let nextDragon = rand(8, 16);
  let auroraTick = 0;
  // the shouted words, drawn once each: stroked text at a new size every frame was the shout's costliest part
  const SPRITE_RES = 1.6;
  const sprites = new Map<string, HTMLCanvasElement>();
  const wordSprite = (text: string, big: boolean) => {
    const key = text + big;
    let c = sprites.get(key);
    if (c) return c;
    const size = (big ? 64 : 40) * SPRITE_RES;
    const font = `700 ${Math.round(size)}px "Cinzel", "Trajan Pro", Georgia, serif`;
    c = document.createElement('canvas');
    const g0 = c.getContext('2d')!;
    g0.font = font;
    c.width = Math.ceil(g0.measureText(text).width + size * 0.4);
    c.height = Math.ceil(size * 1.6);
    const g = c.getContext('2d')!;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const x = c.width / 2, y = c.height * 0.62;
    // a jade edge instead of a blurred glow
    g.strokeStyle = jade;
    g.lineWidth = (big ? 5 : 3.5) * SPRITE_RES;
    g.globalAlpha = 0.55;
    g.strokeText(text, x, y);
    g.globalAlpha = 1;
    g.fillStyle = bone;
    g.fillText(text, x, y);
    // keep it only once the font has loaded, so a fallback-font sprite gets redrawn later
    if (document.fonts?.check(font)) sprites.set(key, c);
    return c;
  };
  // the scene is painted a little wider than the screen so the layers can slide with the mouse
  const M = 36;
  let par = 0; // eased mouse position, -1..1 across the screen
  let lastProf: number[] = []; // the surface of the last range painted
  let lights: { x: number; y: number; ph: number; r: number; win?: boolean }[] = []; // windows and far-off farms
  let smoke: { x: number; y: number }[] = []; // chimneys

  /** a jagged ridge line: midpoint displacement, then light smoothing */
  function ridge(n: number, base: number, rough: number, seed: number): number[] {
    let pts = [base + (hash(seed) - 0.5) * rough, base + (hash(seed + 1) - 0.5) * rough];
    let amp = rough;
    let k = 0;
    while (pts.length < n) {
      const next: number[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        next.push(pts[i], (pts[i] + pts[i + 1]) / 2 + (hash(seed * 7.3 + k++ * 1.37) - 0.5) * amp);
      }
      next.push(pts[pts.length - 1]);
      pts = next;
      amp *= 0.55;
    }
    // resample to n points, then soften the finest jaggies (a moving average over a few px)
    const raw = Array.from({ length: n }, (_, i) => pts[Math.floor((i / (n - 1)) * (pts.length - 1))]);
    return raw.map((_, i) => {
      let sum = 0, cnt = 0;
      for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) (sum += raw[j]), cnt++;
      return sum / cnt;
    });
  }

  /**
   * One mountain range: a row of pointed peaks (each a steep triangle, roughened), lit faces on the left of
   * each summit and shadowed faces on the right, snow caps that run further down the bigger peaks with a
   * ragged lower edge.
   */
  function paintRange(base: number, tall: number, seed: number, rock: string, rockSh: string, snow: string, snowSh: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    tall *= clamp(w / h, 0.5, 1);
    lastProf = [];
    const peaks: { x: number; top: number; k: number; off: number }[] = [];
    for (let x = -80, i = 0; x < w + 120; i++) {
      const height = tall * (0.45 + hash(seed + i * 3.7) * 0.55);
      // k: steepness; off: where the ridge line between the lit and shadowed face meets the foot
      peaks.push({ x, top: base - height, k: 0.55 + hash(seed * 2 + i * 1.3) * 0.5, off: (hash(seed + i * 2.3) - 0.5) * height * 0.7 });
      x += (90 + hash(seed + i * 5.1) * 180) * clamp(w / 1100, 0.4, 1); // narrower screens: smaller, closer peaks
    }
    const rough = ridge(w + 1, 0, 14, seed + 5);
    // the snow's torn lower edge, and a wander for the ridge between each peak's lit and shaded face
    const torn = ridge(w + 1, 0, tall * 0.55, seed + 9), wander = ridge(w + 1, 0, tall * 0.16, seed + 13);
    const snowLine = (x: number) => base - tall * 0.34 + torn[x] * 0.6 + (Math.sin(x * 0.07 + torn[x] * 0.1) * 0.5 + Math.sin(x * 0.19 + seed) * 0.35 + Math.sin(x * 0.43 + torn[x] * 0.3) * 0.3) * tall * 0.05;
    const col = (x: number, y0: number, y1: number, fill: string) => {
      if (y1 > y0) {
        g.fillStyle = fill;
        g.fillRect(x, y0, 1, y1 - y0);
      }
    };
    for (let x = 0; x < w; x++) {
      // the peak that's highest over this column shapes it
      let y = h, pk = peaks[0];
      for (const p of peaks) {
        const py = p.top + Math.abs(x - p.x) * p.k;
        if (py < y) (y = py), (pk = p);
      }
      y = Math.min(base + 30, y + rough[x] * clamp((y - pk.top) / 40, 0, 1)); // summits stay sharp
      lastProf[x] = y;
      // the lit face is left of a line from the summit down to its foot
      const span = base - pk.top;
      let litA = y, litB = base;
      if (pk.off > 0 && x > pk.x) litA = pk.top + ((x - pk.x) * span) / pk.off;
      else if (pk.off <= 0 && x >= pk.x) litB = -1;
      else if (pk.off < 0) litB = Math.min(base, pk.top + ((x - pk.x) * span) / pk.off);
      if (litA > y) litA += wander[x];
      else if (litB > 0 && litB < base) litB += wander[x];
      litA = Math.max(litA, y);
      col(x, y, h, rockSh);
      col(x, litA, litB, rock);
      // snow down to the snow line, with a dusting on lower summits
      const capTo = Math.max(snowLine(x), y + (y - pk.top < 14 ? 6 : 0));
      col(x, y, capTo, snowSh);
      col(x, Math.max(y, litA), Math.min(capTo, litB), snow);
    }
    g.globalCompositeOperation = 'source-atop';
    // ribs and gullies running down from the summits, and bare rock breaking through the snow
    for (const p of peaks) {
      const H = base - p.top;
      for (let i = 0; i < 26; i++) {
        const dir = i % 2 ? 1 : -1, u = hash(seed + p.x + i) ** 0.8 * 0.7, y0 = p.top + H * u, x0 = p.x + dir * (y0 - p.top) * hash(i * 3.3 + p.x) * 0.9 / p.k, len = H * (0.08 + hash(i * 1.9 + p.x) * 0.24);
        g.fillStyle = i % 5 === 0 ? 'rgba(235,248,244,.13)' : i % 3 ? 'rgba(10,22,26,.2)' : 'rgba(10,20,24,.42)';
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x0 + (dir * len * 0.55) / p.k, y0 + len);
        g.lineTo(x0 + (dir * len * 0.3) / p.k, y0 + len * 0.9);
        g.fill();
      }
    }
    // the aurora's light lying on the snow
    const lit = g.createLinearGradient(0, base - tall, 0, base - tall * 0.2);
    lit.addColorStop(0, 'rgba(94,224,180,.26)');
    lit.addColorStop(1, 'rgba(94,224,180,.05)');
    g.fillStyle = lit;
    g.fillRect(0, 0, w, h);
    // mist pools at the foot of the range and evens out the faces
    const mist = g.createLinearGradient(0, base - tall * 0.45, 0, base + 10);
    mist.addColorStop(0, 'rgba(0,0,0,0)');
    mist.addColorStop(1, rockSh);
    g.fillStyle = mist;
    g.fillRect(0, base - tall * 0.45, w, h);
    g.globalCompositeOperation = 'source-over';
    return c;
  }

  /** A citadel on a natural rock arch at the top of a far peak: walls, towers and a great hall with a spire,
   *  only a shade lighter than the mountain, with a few warm windows. `prof` is that range's skyline, `front`
   *  the nearer range's (it mustn't hide it). */
  function paintFortress(c: HTMLCanvasElement, prof: number[], front: number[]) {
    const g = c.getContext('2d')!;
    const s = clamp(h / 900, 0.6, 1.3);
    // the highest far summit in the middle of the view whose foot the nearer range doesn't hide
    const clear = (x: number) => prof[x] + 30 * s < Math.min(front[x], front[Math.min(w - 1, x + Math.round(60 * s))] ?? front[x]);
    let px = -1;
    for (let x = Math.round(w * 0.42); x < w * 0.66; x++) if (clear(x) && (px < 0 || prof[x] < prof[px])) px = x;
    if (px < 0) return;
    const py = prof[px], X = (u: number) => px + u * s, Y = (v: number) => py + v * s;
    const deck = Y(-1), end = Math.min(w - 1, Math.round(X(66)));
    // the arch: a stone bridge reaching out from the summit to the slope below, open underneath
    g.fillStyle = '#22333a';
    g.beginPath();
    g.moveTo(X(-14), prof[Math.round(X(-14))] ?? deck);
    g.lineTo(X(-14), deck);
    g.lineTo(X(60), deck);
    g.lineTo(end, prof[end] + 2);
    g.lineTo(X(58), prof[end] + 2);
    g.quadraticCurveTo(X(40), Y(6), X(20), Y(12));
    g.lineTo(X(6), Y(30));
    g.closePath();
    g.fill();
    // the buildings on top: [x, width, height, roof height, spire?]
    const blocks: [number, number, number, number, boolean][] = [[-10, 5, 15, 7, false], [-2, 9, 9, 5, false], [8, 17, 17, 11, true], [27, 10, 11, 6, false], [39, 8, 8, 4, false], [50, 5, 19, 9, true]];
    g.fillStyle = '#28393f';
    g.fillRect(X(-12), Y(-7), 72 * s, 7 * s); // the curtain wall
    for (let x = -12; x < 60; x += 3) g.fillRect(X(x), Y(-9), 1.6 * s, 2 * s); // crenels
    for (const [x, bw, bh, rh, spire] of blocks) {
      g.fillStyle = '#2b3d43';
      g.fillRect(X(x), Y(-bh), bw * s, bh * s);
      g.fillStyle = '#1d2b30';
      g.beginPath();
      g.moveTo(X(x - 0.8), Y(-bh));
      g.lineTo(X(x + bw / 2), Y(-bh - rh));
      g.lineTo(X(x + bw + 0.8), Y(-bh));
      g.closePath();
      g.fill();
      if (spire) g.fillRect(X(x + bw / 2) - 0.5, Y(-bh - rh - 6), 1, 6 * s);
      // snow on the lit side of the roof
      g.strokeStyle = 'rgba(125,147,149,.7)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(X(x - 0.8), Y(-bh));
      g.lineTo(X(x + bw / 2), Y(-bh - rh));
      g.stroke();
      // a window or two, warm and dim
      g.fillStyle = 'rgba(240,170,90,.7)';
      for (let k = 0; k < (bw > 9 ? 2 : 1); k++) if (hash(x * 3.1 + k) > 0.25) g.fillRect(X(x + bw * (0.3 + k * 0.4)), Y(-bh * 0.6), Math.max(1, s), Math.max(1.5, 1.6 * s));
    }
  }

  function paintBack() {
    back = document.createElement('canvas');
    back.width = w;
    back.height = h;
    const g = back.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#05080a');
    sky.addColorStop(0.5, '#0b1517');
    sky.addColorStop(0.8, '#15262a');
    sky.addColorStop(1, '#1a2c2e');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // stars
    for (let i = 0; i < (w * h) / 2600; i++) {
      const x = hash(i * 3.1) * w, y = hash(i * 7.7) ** 1.5 * h * 0.6;
      g.fillStyle = `rgba(230,240,235,${0.2 + hash(i * 1.9) * 0.6})`;
      g.fillRect(x, y, hash(i * 5.1) > 0.93 ? 2 : 1, hash(i * 5.1) > 0.93 ? 2 : 1);
    }
    // two moons: a big rosy one and a small pale one, with soft halos and a few dark seas
    const moon = (x: number, y: number, r: number, lit: string, dark: string, halo: string) => {
      const hg = g.createRadialGradient(x, y, r * 0.8, x, y, r * 3.2);
      hg.addColorStop(0, halo);
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = hg;
      g.fillRect(x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4);
      const body = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      body.addColorStop(0, lit);
      body.addColorStop(1, dark);
      g.fillStyle = body;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = 'rgba(60,40,50,.1)';
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.ellipse(x + (hash(i * 4.1 + r) - 0.5) * r * 1.4, y + (hash(i * 2.3 + r) - 0.5) * r * 1.4, r * (0.12 + hash(i + r) * 0.2), r * (0.1 + hash(i * 3 + r) * 0.15), hash(i) * 3, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    };
    const big = Math.min(w, h) * 0.075;
    moon(w * 0.7, h * 0.17, big, '#f2d6d2', '#b98c92', 'rgba(220,170,175,.16)');
    moon(w * 0.79, h * 0.27, big * 0.42, '#eef2f4', '#a9b4bc', 'rgba(200,215,230,.12)');
  }

  function paintNear() {
    near = document.createElement('canvas');
    near.width = w;
    near.height = h;
    const g = near.getContext('2d')!;
    ridgeNear = ridge(w + 1, h * 0.86, h * 0.16, 91);
    // the tower stands on the highest point of the left third
    let best = 0;
    for (let x = Math.round(w * 0.05); x < w * 0.3; x++) if (ridgeNear[x] < ridgeNear[best] || best === 0) best = x;
    const s = clamp(h / 900, 0.6, 1.4);
    // flatten a little ledge for it to stand on
    for (let x = best - 30 * s; x < best + 30 * s; x++) if (x >= 0 && x <= w) ridgeNear[Math.round(x)] = Math.min(ridgeNear[Math.round(x)], ridgeNear[best] + 2);
    // a snowfield under the night: moonlit along its brow, sinking into blue-green shadow
    const field = g.createLinearGradient(0, h * 0.76, 0, h);
    field.addColorStop(0, '#5b7676');
    field.addColorStop(0.3, '#35494b');
    field.addColorStop(1, '#101a1d');
    for (let x = 0; x < w; x++) {
      const y = ridgeNear[x];
      g.fillStyle = field;
      g.fillRect(x, y, 1, h - y);
      // a dusting of snow on the near ridge
      g.fillStyle = 'rgba(200,215,212,.55)';
      g.fillRect(x, y, 1, 1 + Math.round(hash(x * 0.71) * 2));
    }
    // wind-carved drifts across it
    for (let i = 0; i < 26; i++) {
      const y0 = h * (0.83 + hash(i * 2.9) * 0.17), x0 = hash(i * 5.3) * w, len = w * (0.12 + hash(i * 1.7) * 0.25), dy = 6 + hash(i) * 14;
      if (y0 < ridgeNear[clamp(Math.round(x0 + len / 2), 0, w)] + 16) continue;
      const dg = g.createLinearGradient(0, y0 - dy, 0, y0 + dy);
      dg.addColorStop(0, `rgba(190,226,216,${0.1 + hash(i * 3) * 0.12})`);
      dg.addColorStop(1, 'rgba(190,226,216,0)');
      g.fillStyle = dg;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(x0 + len * 0.4, y0 - dy * 1.6, x0 + len, y0);
      g.quadraticCurveTo(x0 + len * 0.5, y0 + dy * 1.2, x0, y0);
      g.fill();
    }
    // pines along the ridge (not on the tower's ledge)
    g.fillStyle = '#081012';
    for (let x = 4; x < w; x += 7 + hash(x) * 18) {
      if (Math.abs(x - best) < 40 * s) continue;
      const ph = (20 + hash(x * 3.3) * 46) * s;
      spruce(g, x, ridgeNear[Math.round(x)] + 3, ph, '#0b1517', 0.35, '#86a5a2');
    }
    // the watchtower: a round stone tower, wider at the base, crenellated top, one lit window
    const tx = best, ty = ridgeNear[best] + 2, th = 120 * s, tw = 30 * s;
    tower = { x: tx, y: ty - th * 0.78, s };
    g.fillStyle = '#121a1c';
    g.beginPath();
    g.moveTo(tx - tw * 0.62, ty);
    g.lineTo(tx - tw * 0.5, ty - th);
    g.lineTo(tx + tw * 0.5, ty - th);
    g.lineTo(tx + tw * 0.62, ty);
    g.closePath();
    g.fill();
    // stone courses
    g.strokeStyle = 'rgba(255,255,255,.04)';
    g.lineWidth = 1;
    for (let y = ty - 8 * s; y > ty - th; y -= 8 * s) {
      g.beginPath();
      g.moveTo(tx - tw * 0.6, y);
      g.lineTo(tx + tw * 0.6, y);
      g.stroke();
    }
    // the parapet, overhanging, with merlons
    g.fillStyle = '#141d1f';
    g.fillRect(tx - tw * 0.66, ty - th - 6 * s, tw * 1.32, 8 * s);
    for (let i = 0; i < 5; i++) g.fillRect(tx - tw * 0.66 + i * tw * 0.31, ty - th - 13 * s, tw * 0.18, 8 * s);
    // snow on the parapet
    g.fillStyle = 'rgba(210,222,220,.7)';
    g.fillRect(tx - tw * 0.66, ty - th - 6 * s, tw * 1.32, 2 * s);
    // the window (lit at frame time)
    g.fillStyle = '#2a1a0c';
    g.fillRect(tx - 3 * s, ty - th * 0.8, 6 * s, 10 * s);
    paintVillage(g, s);
    // big snowy pines close by, framing the view
    for (const [fx, ph] of [[-0.005, 0.44], [0.045, 0.3], [0.1, 0.17], [0.9, 0.2], [0.955, 0.34], [1.005, 0.5]]) spruce(g, w * fx, h * 1.03, h * ph, '#071012', 0.75, '#8fb3ae');
  }

  /** a village in a dip of the near ridge: a mead hall, longhouses and huts with crossed gable beams and
   *  snowy roofs, lit windows and smoking chimneys, behind a palisade with a torch-lit gate */
  function paintVillage(g: CanvasRenderingContext2D, s: number) {
    s *= 1.5;
    let vx = Math.round(w * 0.62);
    for (let x = Math.round(w * 0.6); x < w * 0.8; x++) if (ridgeNear[x] > ridgeNear[vx]) vx = x;
    const n = w < 700 ? 5 : 8;
    const gyAt = (x: number) => ridgeNear[clamp(Math.round(x), 0, w)] + 4 * s;
    // the hall in the middle, the rest round it; two rows, the back one a little higher up the slope
    const spots = Array.from({ length: n }, (_, i) => {
      const k = i - (n - 1) / 2;
      return { x: vx + k * 26 * s + (hash(i * 9.1) - 0.5) * 10 * s, back: i % 2 === 1, hall: i === Math.floor(n / 2), i };
    }).sort((a, b) => Number(b.back) - Number(a.back) || gyAt(a.x) - gyAt(b.x));
    for (const { x: hx, back, hall, i } of spots) {
      const gy = gyAt(hx) - (back ? 5 * s : 0);
      const k = back ? 0.82 : 1;
      const hw = (hall ? 40 : 15 + hash(i * 3.7) * 12) * s * k, hh = (hall ? 15 : 9 + hash(i * 1.9) * 5) * s * k;
      const roof = hw * (hall ? 0.5 : 0.62); // steep, to shed the snow
      const x0 = hx - hw / 2, top = gy - hh;
      // walls: dark timber, upright planks, the shaded side
      g.fillStyle = back ? '#182124' : '#1f2a2c';
      g.fillRect(x0, top, hw, hh + 6 * s);
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.fillRect(x0 + hw * 0.62, top, hw * 0.38, hh + 6 * s);
      g.fillStyle = 'rgba(0,0,0,.35)';
      for (let px = x0 + 3 * s; px < x0 + hw - 1; px += 3 * s) g.fillRect(px, top + 1, 0.8, hh + 5 * s);
      // a door (the hall's is wide, under a little porch)
      const dw = (hall ? 7 : 4) * s * k, dh = (hall ? 9 : 6) * s * k;
      g.fillStyle = '#0b0f10';
      g.fillRect(hx - dw / 2, gy - dh + 2 * s, dw, dh);
      // the roof
      g.fillStyle = '#231d1a';
      g.beginPath();
      g.moveTo(x0 - 3 * s, top + 1);
      g.lineTo(hx, top - roof);
      g.lineTo(x0 + hw + 3 * s, top + 1);
      g.closePath();
      g.fill();
      // a thick cap of snow, sagging a little between the eaves
      g.fillStyle = 'rgba(222,232,229,.9)';
      g.beginPath();
      g.moveTo(x0 - 3.5 * s, top + 1.5);
      g.lineTo(hx, top - roof - 1);
      g.lineTo(x0 + hw + 3.5 * s, top + 1.5);
      g.lineTo(x0 + hw + 1 * s, top + 2.5 * s);
      g.quadraticCurveTo(hx + hw * 0.25, top - roof * 0.35, hx, top - roof + 4 * s);
      g.quadraticCurveTo(hx - hw * 0.25, top - roof * 0.35, x0 - 1 * s, top + 2.5 * s);
      g.closePath();
      g.fill();
      // crossed gable beams at the peak, carved into little heads on the hall
      g.strokeStyle = '#120e0c';
      g.lineWidth = 1.4 * s;
      g.lineCap = 'round';
      const bl = (hall ? 7 : 5) * s;
      g.beginPath();
      g.moveTo(hx - bl * 0.3, top - roof + bl * 0.5);
      g.lineTo(hx + bl * 0.6, top - roof - bl * 0.6);
      g.moveTo(hx + bl * 0.3, top - roof + bl * 0.5);
      g.lineTo(hx - bl * 0.6, top - roof - bl * 0.6);
      g.stroke();
      if (hall) {
        g.fillStyle = '#120e0c';
        for (const d of [-1, 1]) g.fillRect(hx + d * bl * 0.6 - (d > 0 ? 0 : 2 * s), top - roof - bl * 0.6 - 1 * s, 2 * s, 1.6 * s);
      }
      // snow drifted up against the walls
      g.fillStyle = 'rgba(215,226,223,.75)';
      g.beginPath();
      g.ellipse(hx, gy + 4 * s, hw * 0.62, 3 * s, 0, Math.PI, 0);
      g.fill();
      // a chimney on some (the hall always): smoke at frame time
      if (hall || hash(i * 5.3) < 0.6) {
        const cx = hx + hw * 0.2;
        g.fillStyle = '#0a1012';
        g.fillRect(cx, top - roof * 0.62, 3 * s, roof * 0.45);
        g.fillStyle = 'rgba(222,232,229,.9)';
        g.fillRect(cx - 0.5, top - roof * 0.62 - 1, 3 * s + 1, 1.5 * s);
        smoke.push({ x: cx + 1.5 * s, y: top - roof * 0.62 });
      }
      // windows either side of the door (lit at frame time)
      for (const d of hw > 20 * s ? [-1, 1] : [hash(i) < 0.5 ? -1 : 1]) {
        lights.push({ x: hx + d * hw * 0.3, y: top + hh * 0.4, ph: hash(i * 7 + d) * 20, r: s * 0.7 * k, win: true });
      }
    }
    // the palisade in front: sharpened stakes with snow on their tips, a gap for the gate, a torch either side
    const half = (n / 2) * 26 * s + 14 * s;
    for (let x = vx - half; x <= vx + half; x += 3.2 * s) {
      if (Math.abs(x - vx) < 6 * s) continue;
      const gy = gyAt(x) + 8 * s, sh = (7 + hash(x * 0.7) * 2.5) * s;
      g.fillStyle = '#100c0a';
      g.beginPath();
      g.moveTo(x - 1.3 * s, gy);
      g.lineTo(x - 1.3 * s, gy - sh);
      g.lineTo(x, gy - sh - 2.2 * s);
      g.lineTo(x + 1.3 * s, gy - sh);
      g.lineTo(x + 1.3 * s, gy);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(225,234,231,.85)';
      g.fillRect(x - 0.6 * s, gy - sh - 1.6 * s, 1.2 * s, 1 * s);
    }
    g.fillStyle = '#100c0a';
    g.fillRect(vx - half, gyAt(vx - half) + 4 * s, half * 2, 1.2 * s); // the rail holding them together
    for (const d of [-1, 1]) {
      const tx = vx + d * 7 * s, ty = gyAt(tx) + 8 * s;
      g.fillRect(tx - 0.8 * s, ty - 12 * s, 1.6 * s, 12 * s);
      lights.push({ x: tx, y: ty - 13 * s, ph: hash(tx) * 20, r: s * 0.9, win: false });
    }
  }

  /** a few lonely farms on the lower slopes of the mid range */
  function placeFarms(base: number) {
    let tries = 0;
    for (let n = 0; n < (w < 700 ? 4 : 9) && tries < 200; tries++) {
      const x = Math.round(hash(tries * 3.3 + 5) * w);
      const surf = lastProf[x];
      if (surf === undefined) continue;
      const top = Math.max(surf + 14, h * 0.67); // below the snow
      const y = top + hash(tries * 1.7) * Math.max(0, base - top - 8);
      if (y > base - 6 || y > ridgeNear[x] - 10) continue;
      lights.push({ x, y, ph: hash(tries) * 20, r: 0.7 + hash(tries * 2.9) * 0.5 });
      n++;
    }
  }

  // the aurora's colour from its foot (0) to its top (1): pale mint, jade, then blue and violet fading out.
  // Premultiplied by its strength, so curtains just add up where they overlap.
  const RAMP = Array.from({ length: 64 }, (_, i) => {
    const u = i / 63;
    const stops: [number, number, number, number, number][] = [[0, 160, 255, 215, 0.25], [0.08, 160, 255, 215, 0.9], [0.3, 70, 220, 160, 0.55], [0.7, 90, 120, 220, 0.22], [1, 160, 80, 200, 0]];
    let k = 0;
    while (k < stops.length - 2 && u > stops[k + 1][0]) k++;
    const [u0, r0, g0, b0, a0] = stops[k], [u1, r1, g1, b1, a1] = stops[k + 1];
    const f = (u - u0) / (u1 - u0);
    const a = a0 + (a1 - a0) * f;
    return [(r0 + (r1 - r0) * f) * a, (g0 + (g1 - g0) * f) * a, (b0 + (b1 - b0) * f) * a];
  });
  let acc: Float32Array | null = null;
  let img: ImageData | null = null;

  function drawAurora(t: number, mx: number, my: number, active: boolean) {
    if (!aur) return;
    const g = aur.getContext('2d')!;
    const aw = aur.width, ah = Math.round(aur.height * 0.56); // it never reaches lower than this
    if (!acc || acc.length !== aw * ah * 3) {
      acc = new Float32Array(aw * ah * 3);
      img = g.createImageData(aw, ah);
    }
    acc.fill(0);
    const bands = [
      { base: 0.31, amp: 0.075, len: 0.3, ph: 0, a: 0.6 },
      { base: 0.4, amp: 0.05, len: 0.2, ph: 2.1, a: 0.36 },
      { base: 0.22, amp: 0.04, len: 0.12, ph: 4.4, a: 0.25 },
    ];
    for (let i = 0; i < aw; i++) {
      const X = i * AS;
      // the cursor bends the curtains up and away
      const near = active ? Math.exp(-(((X - mx) / 140) ** 2)) * clamp(1 - Math.abs(my - h * 0.3) / (h * 0.4), 0, 1) : 0;
      push[i] = (push[i] ?? 0) + (near * 70 - (push[i] ?? 0)) * 0.1;
      glowAt[i] = (glowAt[i] ?? 0) + (near - (glowAt[i] ?? 0)) * 0.08;
      // shockwaves ripple through
      let ripple = 0;
      for (const s of shouts) {
        const age = t - s.t0, d = Math.hypot(X - s.x, h * 0.3 - s.y);
        const front = age * 700;
        if (Math.abs(d - front) < 160) ripple += Math.sin((d - front) * 0.04) * 26 * s.power * Math.max(0, 1 - age / 2.2);
      }
      for (const b of bands) {
        const foot = (b.base * h + Math.sin(X * 0.0042 + t * 0.12 + b.ph) * b.amp * h + Math.sin(X * 0.013 - t * 0.21 + b.ph * 2) * b.amp * h * 0.35 - push[i] + ripple) / AS;
        // folds: brightness varies along the curtain and drifts sideways
        const fold = Math.max(0, Math.sin(X * 0.011 + t * 0.35 + b.ph) * 0.7 + Math.sin(X * 0.031 - t * 0.5 + b.ph * 3) * 0.3 + 0.38) ** 1.4;
        if (fold < 0.01) continue; // gaps between the curtains
        // fine vertical rays
        const ray = 0.62 + 0.2 * Math.sin(X * 0.09 + t * 0.9 + b.ph) + 0.18 * Math.sin(X * 0.23 - t * 0.7 + b.ph * 5);
        const k = clamp(b.a * fold * ray * 1.4 * (1 + flare * 1.2 + glowAt[i] * 1.1), 0, 1); // brighter under the cursor
        const len = (b.len * h * (0.6 + fold * 0.5 + ray * 0.3)) / AS;
        // a faint haze just under the foot, so the bright edge doesn't leave a dark shape below it
        const haze = len * 0.25;
        for (let y = Math.max(0, Math.ceil(foot)); y <= Math.min(ah - 1, foot + haze); y++) {
          const f = (1 - (y - foot) / haze) * 0.3 * k;
          const o = (y * aw + i) * 3;
          acc[o] += 150 * f;
          acc[o + 1] += 240 * f;
          acc[o + 2] += 200 * f;
        }
        const y1 = Math.min(ah - 1, Math.floor(foot)), y0 = Math.max(0, Math.ceil(foot - len));
        for (let y = y0; y <= y1; y++) {
          const c = RAMP[Math.min(63, Math.round(((foot - y) / len) * 63))];
          const o = (y * aw + i) * 3;
          acc[o] += c[0] * k;
          acc[o + 1] += c[1] * k;
          acc[o + 2] += c[2] * k;
        }
      }
    }
    // to pixels: the brightest channel is the strength, the colour is what's left
    const d = img!.data;
    for (let p = 0, q = 0; p < acc.length; p += 3, q += 4) {
      const r = acc[p], gg = acc[p + 1], bb = acc[p + 2];
      const a = Math.min(255, Math.max(r, gg, bb));
      if (a < 1) {
        d[q + 3] = 0;
        continue;
      }
      const sc = 255 / Math.max(r, gg, bb, 1);
      d[q] = r * sc;
      d[q + 1] = gg * sc;
      d[q + 2] = bb * sc;
      d[q + 3] = a;
    }
    g.putImageData(img!, 0, 0);
  }

  function drawDragon(ctx: CanvasRenderingContext2D, d: NonNullable<typeof dragon>, t: number) {
    const dir = d.vx >= 0 ? 1 : -1, s = d.s * 1.75, hide = '#1d2f33', rim = 'rgba(170,255,226,.95)'; // the aurora on its back
    // the downstroke is quicker than the lift
    const flap = Math.sin(d.ph + Math.sin(d.ph) * 0.35);
    ctx.save();
    ctx.translate(d.x, d.y - flap * 3 * s); // its body rides the beat
    ctx.scale(dir * s, s);
    ctx.rotate(clamp(d.vy * 0.004, -0.5, 0.5));
    // a wing: arm out to the wrist, four long fingers fanned behind it, the skin sagging between their tips
    const wing = (far: boolean) => {
      const a = flap * (far ? 0.85 : 1) * 0.9 + 0.2, ox = far ? 5 : 0, wr = [13 + ox, -5 - 17 * a];
      const tips = [[-1 + ox, -8 - 40 * a], [-17 + ox, -5 - 32 * a], [-29 + ox, -2 - 19 * a], [-33 + ox, 1 - 5 * a]];
      ctx.beginPath();
      ctx.moveTo(8 + ox, -2);
      ctx.lineTo(wr[0], wr[1]);
      ctx.quadraticCurveTo(wr[0] - 3, (wr[1] + tips[0][1]) / 2, tips[0][0], tips[0][1]);
      for (let i = 1; i < 4; i++) ctx.quadraticCurveTo((tips[i - 1][0] + tips[i][0]) / 2 + 5, (tips[i - 1][1] + tips[i][1]) / 2 + 5 * a, tips[i][0], tips[i][1]);
      ctx.quadraticCurveTo(-18, -1, -9, 1);
      ctx.closePath();
      ctx.fillStyle = far ? '#26413f' : '#34565a';
      ctx.fill();
      ctx.strokeStyle = far ? '#182a2a' : hide;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const [x, y] of tips) ctx.moveTo(wr[0], wr[1]), ctx.quadraticCurveTo((wr[0] + x) / 2 + 3, (wr[1] + y) / 2 - 2 * a, x, y);
      ctx.stroke();
      ctx.lineWidth = 2.6;
      ctx.beginPath(), ctx.moveTo(6 + ox, -1), ctx.lineTo(wr[0], wr[1]), ctx.stroke();
      if (far) return;
      ctx.strokeStyle = rim;
      ctx.lineWidth = 0.8;
      ctx.beginPath(), ctx.moveTo(9, -4), ctx.lineTo(wr[0] + 0.8, wr[1] - 0.6), ctx.quadraticCurveTo(wr[0] - 2, (wr[1] + tips[0][1]) / 2 - 1, tips[0][0], tips[0][1]), ctx.stroke();
    };
    wing(true);
    const tw = Math.sin(t * 2 + d.ph * 0.3) * 4, nod = Math.sin(d.ph - 0.8) * 1.6;
    ctx.fillStyle = hide;
    // one line from the nose down the neck and chest to a tail that ends in a blade
    ctx.beginPath();
    ctx.moveTo(41, -6 + nod);
    ctx.lineTo(34, -8.6 + nod);
    ctx.lineTo(29, -8.4 + nod);
    ctx.quadraticCurveTo(21, -9, 14, -5);
    ctx.quadraticCurveTo(2, -7, -12, -3);
    ctx.quadraticCurveTo(-30, -2 + tw, -50, -2 - tw);
    ctx.quadraticCurveTo(-60, -3 - tw, -68, 0);
    ctx.lineTo(-76, -4);
    ctx.lineTo(-73, 1.4);
    ctx.lineTo(-77, 6);
    ctx.lineTo(-67, 2);
    ctx.quadraticCurveTo(-58, 0 - tw, -49, 1 - tw);
    ctx.quadraticCurveTo(-30, 4 + tw, -13, 5);
    ctx.quadraticCurveTo(4, 9, 15, 2);
    ctx.quadraticCurveTo(22, -3, 29, -3.6 + nod);
    ctx.lineTo(36, -2.8 + nod);
    ctx.closePath();
    ctx.fill();
    // horns swept back, legs tucked under, spines along the neck and tail
    ctx.beginPath();
    ctx.moveTo(31, -8 + nod), ctx.quadraticCurveTo(25, -11 + nod, 20, -15 + nod), ctx.quadraticCurveTo(24, -9 + nod, 28, -7 + nod);
    ctx.moveTo(33, -8 + nod), ctx.quadraticCurveTo(29, -13 + nod, 25, -17 + nod), ctx.quadraticCurveTo(28, -10 + nod, 31, -7 + nod);
    ctx.moveTo(-6, 5), ctx.lineTo(-18, 10), ctx.lineTo(-25, 9), ctx.lineTo(-15, 5.6), ctx.lineTo(-12, 3);
    ctx.moveTo(9, 5), ctx.lineTo(4, 10), ctx.lineTo(-2, 10.6), ctx.lineTo(3, 6.4);
    for (let i = 0; i < 12; i++) {
      const x = 22 - i * 6.4, y = i < 2 ? -7.4 : i < 6 ? -5 : -2.6 + (tw * (i - 5) * -0.1);
      ctx.moveTo(x, y + 1), ctx.lineTo(x - 4, y - 3 + i * 0.14), ctx.lineTo(x - 3.4, y + 1);
    }
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 0.8;
    ctx.beginPath(), ctx.moveTo(40, -6.4 + nod), ctx.lineTo(34, -9 + nod), ctx.lineTo(29, -8.8 + nod), ctx.quadraticCurveTo(21, -9.4, 14, -5.4), ctx.quadraticCurveTo(2, -7.4, -12, -3.4), ctx.stroke();
    ctx.fillStyle = '#ffb45a'; // the eye
    ctx.fillRect(32.6, -7.4 + nod, 1.6, 1);
    wing(false);
    ctx.restore();
    // hit by a shout, it answers with fire
    if (d.hit > 0.35) {
      const mx = d.x + dir * 41 * s, my = d.y - 4 * s;
      drawGlow(ctx, mx, my, 5 * s, '#ff9a3a', 0.7);
      for (let i = 0; i < 4; i++) fires.push(bit({ x: mx, y: my, vx: dir * rand(5, 9) * s + d.vx / 60, vy: rand(-0.6, 1.8) * s, decay: rand(0.02, 0.035), r: rand(1.6, 3) * s, c: pickFire() }));
      ctx.globalAlpha = 1;
    }
  }
  let fires: Bit[] = [];
  const pickFire = () => (Math.random() < 0.35 ? '#ffe2a0' : Math.random() < 0.6 ? '#ff9a3a' : '#e8481f');

  return {
    dev: { Dragon: () => (nextDragon = 0) },
    // soft light and snow: no need for every device pixel
    maxDpr: 1,
    resize(nw, nh) {
      // paint everything M px wider on each side; the frame slides the layers by up to M
      w = nw + M * 2;
      h = nh;
      lights = [];
      smoke = [];
      paintBack();
      ranges = [
        paintRange(h * 0.6, h * 0.3, 11, '#1c2c30', '#152327', '#7d9395', '#5b7073'),
      ];
      const farProf = lastProf;
      ranges.push(paintRange(h * 0.76, h * 0.32, 37, '#131e21', '#0d1618', '#d3e0dd', '#90a5a5'));
      paintFortress(ranges[0], farProf, lastProf);
      paintNear();
      placeFarms(h * 0.76);
      w = nw;
      // the far range never moves either: paint it into the sky (the aurora is drawn above it, but only over the sky)
      back!.getContext('2d')!.drawImage(ranges[0], 0, 0);
      // the mid range and the near ridge never move apart: one layer
      const fg = ranges[1].getContext('2d')!;
      fg.drawImage(near!, 0, 0);
      near = ranges[1];
      aur = document.createElement('canvas');
      aur.width = Math.ceil(w / AS);
      aur.height = Math.ceil(h / AS);
      push = [];
      glowAt = [];
      flakes = Array.from({ length: Math.round(clamp((w * h) / 9000, 60, 220)) }, () => {
        const z = rand(0.3, 1);
        return { x: rand(0, w), y: rand(0, h), vx: 0, vy: 0, r: z * 2.2, a: 0.3 + z * 0.6, z };
      });
    },
    click(x, y, f) {
      const t = f.t;
      combo = t - lastShout < 1.3 ? Math.min(3, combo + 1) : 1;
      lastShout = t;
      const power = combo === 3 ? 2.2 : 1;
      shouts.push({ x, y, t0: t, power });
      words = words.filter((wd) => Math.hypot(wd.x - x, wd.y - (y - 30)) > 120); // the new word replaces the last one
      words.push({ x, y: y - 30, text: WORDS[combo - 1], life: 1, big: combo === 3 });
      flare = Math.min(1.5, flare + 0.5 * power);
      if (combo === 3) {
        shake = 1;
        combo = 0;
      }
      // the blast throws the snow outwards
      for (const fl of flakes) {
        const dx = fl.x - x, dy = fl.y - y, d = Math.hypot(dx, dy) || 1;
        const k = Math.max(0, 1 - d / (420 * power)) * 14 * power * fl.z;
        fl.vx += (dx / d) * k;
        fl.vy += (dy / d) * k;
      }
      // the dragon takes it badly
      if (dragon && Math.hypot(dragon.x - x, dragon.y - y) < 160 * power) {
        dragon.hit = 1;
        if (power > 2) badgeEvent('unrelenting-force'); // the full DAH!, right at it
        dragon.vy = -120;
        dragon.vx = Math.sign(dragon.vx || 1) * 260;
      }
    },
    frame({ ctx, t, dt, mouse: m, paint }) {
      if (!back || !near) return;
      shouts = shouts.filter((s) => t - s.t0 < 2.4);
      flare = Math.max(0, flare - dt * 0.8);
      ctx.save();
      if (shake > 0) {
        shake = Math.max(0, shake - dt * 2.2);
        // whole pixels: a fractional shift resamples every full-screen layer
        ctx.translate(Math.round((Math.random() - 0.5) * 14 * shake), Math.round((Math.random() - 0.5) * 10 * shake));
      }
      // the layers slide with the mouse: the sky a little, the near ridge more
      par += ((m.active ? clamp((m.x / w) * 2 - 1, -1, 1) : 0) - par) * Math.min(1, dt * 3);
      const offBack = -M - par * M * 0.3, offNear = -M - par * M * 0.9;
      ctx.drawImage(back, offBack, 0);
      // the aurora moves slowly: redraw it every other frame
      // only on steps that are shown: catch-up steps used to redo it for nothing, compounding a slow frame
      if (paint && (auroraTick = (auroraTick + 1) % 2) === 0) drawAurora(t, m.x, m.y, m.active); // shouts included: every frame was too heavy
      if (aur) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.imageSmoothingEnabled = true;
        const top = Math.round(aur.height * 0.56); // the curtains never reach lower than this
        ctx.drawImage(aur, 0, 0, aur.width, top, 0, 0, aur.width * AS, top * AS);
        ctx.globalCompositeOperation = 'source-over';
      }

      // the dragon, far off
      nextDragon -= dt;
      if (!dragon && nextDragon <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const s = clamp(h / 900, 0.6, 1.3) * rand(0.8, 1.15);
        dragon = { x: dir > 0 ? -170 : w + 170, y: rand(0.16, 0.32) * h, vx: dir * rand(55, 75) * s, vy: 0, s, ph: 0, hit: 0 };
      }
      if (dragon) {
        const d = dragon;
        d.ph += dt * (d.hit > 0 ? 9 : 3.4);
        d.hit = Math.max(0, d.hit - dt * 0.5);
        d.vy += (Math.sin(t * 0.4) * 8 - d.vy) * dt * 0.8; // a slow glide up and down
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        drawDragon(ctx, d, t);
        if (d.x < -200 || d.x > w + 200 || d.y < -150) {
          dragon = null;
          nextDragon = rand(40, 80);
        }
      }
      fires = stepBits(fires, 0.02, 0.965);
      for (const f of fires) drawGlow(ctx, f.x, f.y, f.r * (1.7 - f.life), f.life > 0.35 ? f.c : '#5a4038', f.life * 0.75);
      ctx.globalAlpha = 1;
      ctx.drawImage(near, offNear, 0); // the mid range with the near ridge on it
      ctx.save();
      ctx.translate(offNear, 0);
      // the tower's window and torch
      const flick = 0.8 + Math.sin(t * 9) * 0.1 + Math.sin(t * 13.7) * 0.08;
      ctx.fillStyle = `rgba(255,180,90,${0.75 * flick})`;
      ctx.fillRect(tower.x - 3 * tower.s, tower.y - 1, 6 * tower.s, 10 * tower.s);
      drawGlow(ctx, tower.x, tower.y + 4 * tower.s, 7 * tower.s * flick, '#ffb060', 0.35);
      // village windows and far-off farms, each flickering on its own
      for (const l of lights) {
        const f = 0.82 + Math.sin(t * 7 + l.ph) * 0.08 + Math.sin(t * 11.3 + l.ph * 2) * 0.06;
        if (l.win) {
          ctx.fillStyle = `rgba(255,190,100,${0.85 * f})`;
          ctx.fillRect(l.x - 2 * l.r, l.y - 2.5 * l.r, 4 * l.r, 5 * l.r);
          drawGlow(ctx, l.x, l.y, 5 * l.r * f, '#ffb060', 0.18);
        } else {
          ctx.fillStyle = `rgba(255,200,120,${0.9 * f})`;
          ctx.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
          drawGlow(ctx, l.x, l.y, 4.5 * l.r * f, '#ffa850', 0.22);
        }
      }
      // chimney smoke curling off on the wind
      ctx.fillStyle = '#9fb0ae';
      for (const [j, c] of smoke.entries()) {
        for (let i = 0; i < 7; i++) {
          const a = ((t * 0.35 + i / 7 + j * 0.13) % 1);
          ctx.globalAlpha = 0.14 * (1 - a);
          ctx.beginPath();
          ctx.arc(c.x + a * 26 + Math.sin(a * 6 + t + j) * 3, c.y - a * 34, 2 + a * 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // snow: falls slow, drifts on the wind, stirred by the cursor
      const wind = Math.sin(t * 0.13) * 0.4 + 0.3;
      ctx.fillStyle = '#eef4f2';
      for (const fl of flakes) {
        if (m.active) {
          // the cursor stirs the snow: dragged along, and swirled round it in a little eddy
          const dx = fl.x - m.x, dy = fl.y - m.y, d2 = dx * dx + dy * dy;
          if (d2 < 16000) {
            const d = Math.sqrt(d2) || 1, f = (1 - d / 126) * fl.z;
            fl.vx += m.vx * 0.02 * f + (-dy / d) * 0.12 * f + (dx / d) * 0.05 * f;
            fl.vy += m.vy * 0.02 * f + (dx / d) * 0.12 * f + (dy / d) * 0.05 * f;
          }
        }
        fl.vx *= 0.96;
        fl.vy *= 0.96;
        fl.x += (wind + Math.sin(t * 0.8 + fl.y * 0.01) * 0.25) * fl.z + fl.vx;
        fl.y += 0.6 * fl.z + 0.2 + fl.vy;
        if (fl.y > h + 4) (fl.y = -4), (fl.x = rand(0, w));
        if (fl.y < -40) fl.y = h + 2;
        if (fl.x > w + 4) fl.x = -4;
        if (fl.x < -4) fl.x = w + 4;
        ctx.globalAlpha = fl.a;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // the shout: a wall of air rolling out, streaked with driven snow, and the words
      for (const s of shouts) {
        const age = t - s.t0, reach = 420 * Math.min(1.7, s.power), k = Math.min(1, age / 0.85), R = reach * (1 - (1 - k) ** 2.2), a = 1 - k;
        if (a <= 0) continue;
        drawGlow(ctx, s.x, s.y, (5 + k * 20) * Math.min(1.6, s.power), jade, a * a * 0.55);
        drawRing(ctx, s.x, s.y, R, bone, a * a * 0.8);
        drawRing(ctx, s.x, s.y, R * 0.78, jade, a * a * 0.7);
        const n = s.power > 1 ? 34 : 20;
        for (let i = 0; i < n; i++) {
          const an = (i / n) * Math.PI * 2 + hash(i * 3.1 + s.t0) * 0.3, r = R * (0.62 + hash(i * 7.7 + s.t0) * 0.5);
          drawStreak(ctx, s.x + Math.cos(an) * r, s.y + Math.sin(an) * r, Math.cos(an), Math.sin(an), 26 + 60 * a, 1.1, '#f2fbf8', a * 0.85);
        }
      }
      ctx.globalAlpha = 1;
      words = words.filter((wd) => (wd.life -= dt / (wd.big ? 1.8 : 1.2)) > 0);
      for (const wd of words) {
        const k = 1 - wd.life;
        const sp = wordSprite(wd.text, wd.big);
        const sc = (1 + k * 0.25) / SPRITE_RES;
        ctx.globalAlpha = Math.min(1, wd.life * 2);
        ctx.drawImage(sp, wd.x - (sp.width * sc) / 2, wd.y - k * 30 - sp.height * sc * 0.62, sp.width * sc, sp.height * sc);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    },
  };
}
