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
import { clamp, drawGlow, rand, type Effect } from './kit';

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
  let push: number[] = []; // per aurora column: how far the cursor has bent it
  let flakes: { x: number; y: number; vx: number; vy: number; r: number; a: number; z: number }[] = [];
  let shouts: { x: number; y: number; t0: number; power: number }[] = [];
  let words: { x: number; y: number; text: string; life: number; big: boolean }[] = [];
  let combo = 0, lastShout = -9;
  let shake = 0;
  let flare = 0;
  let dragon: { x: number; y: number; vx: number; vy: number; s: number; ph: number; hit: number } | null = null;
  let nextDragon = rand(8, 16);
  let auroraTick = 0;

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
    const peaks: { x: number; top: number; k: number; off: number }[] = [];
    for (let x = -80, i = 0; x < w + 120; i++) {
      const height = tall * (0.45 + hash(seed + i * 3.7) * 0.55);
      // k: steepness; off: where the ridge line between the lit and shadowed face meets the foot
      peaks.push({ x, top: base - height, k: 0.55 + hash(seed * 2 + i * 1.3) * 0.5, off: (hash(seed + i * 2.3) - 0.5) * height * 0.7 });
      x += (90 + hash(seed + i * 5.1) * 180) * clamp(w / 1100, 0.4, 1); // narrower screens: smaller, closer peaks
    }
    const rough = ridge(w + 1, 0, 14, seed + 5);
    const snowLine = (x: number) => base - tall * 0.5 + Math.abs(((x * 0.05 + seed) % 2) - 1) * 14 + Math.sin(x * 0.013 + seed) * tall * 0.06 + Math.sin(x * 0.21 + seed) * 2;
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
      // the lit face is left of a line from the summit down to its foot
      const span = base - pk.top;
      let litA = y, litB = base;
      if (pk.off > 0 && x > pk.x) litA = pk.top + ((x - pk.x) * span) / pk.off;
      else if (pk.off <= 0 && x >= pk.x) litB = -1;
      else if (pk.off < 0) litB = Math.min(base, pk.top + ((x - pk.x) * span) / pk.off);
      litA = Math.max(litA, y);
      col(x, y, h, rockSh);
      col(x, litA, litB, rock);
      // snow down to the snow line, with a dusting on lower summits
      const capTo = Math.max(snowLine(x), y + (y - pk.top < 14 ? 6 : 0));
      col(x, y, capTo, snowSh);
      col(x, Math.max(y, litA), Math.min(capTo, litB), snow);
    }
    // mist pools at the foot of the range and evens out the faces
    g.globalCompositeOperation = 'source-atop';
    const mist = g.createLinearGradient(0, base - tall * 0.45, 0, base + 10);
    mist.addColorStop(0, 'rgba(0,0,0,0)');
    mist.addColorStop(1, rockSh);
    g.fillStyle = mist;
    g.fillRect(0, base - tall * 0.45, w, h);
    g.globalCompositeOperation = 'source-over';
    return c;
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
    for (let x = 0; x < w; x++) {
      const y = ridgeNear[x];
      g.fillStyle = '#0a1012';
      g.fillRect(x, y, 1, h - y);
      // a dusting of snow on the near ridge
      g.fillStyle = 'rgba(200,215,212,.55)';
      g.fillRect(x, y, 1, 1 + Math.round(hash(x * 0.71) * 2));
    }
    // pines along the ridge (not on the tower's ledge)
    g.fillStyle = '#081012';
    for (let x = 4; x < w; x += 7 + hash(x) * 18) {
      if (Math.abs(x - best) < 40 * s) continue;
      const ph = (16 + hash(x * 3.3) * 34) * s, pw = ph * 0.32;
      const y = ridgeNear[Math.round(x)] + 3;
      g.beginPath();
      g.moveTo(x, y - ph);
      for (let i = 1; i <= 4; i++) {
        const yy = y - ph + (ph * i) / 4;
        g.lineTo(x + (pw * i) / 4 + 2, yy);
        g.lineTo(x + (pw * i) / 8, yy - 2);
      }
      g.lineTo(x + 1, y);
      g.lineTo(x - 1, y);
      for (let i = 4; i >= 1; i--) {
        const yy = y - ph + (ph * i) / 4;
        g.lineTo(x - (pw * i) / 8, yy - 2);
        g.lineTo(x - (pw * i) / 4 - 2, yy);
      }
      g.closePath();
      g.fill();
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
      { base: 0.3, amp: 0.07, len: 0.22, ph: 0, a: 0.55 },
      { base: 0.4, amp: 0.05, len: 0.16, ph: 2.1, a: 0.4 },
      { base: 0.22, amp: 0.04, len: 0.12, ph: 4.4, a: 0.25 },
    ];
    for (let i = 0; i < aw; i++) {
      const X = i * AS;
      // the cursor bends the curtains up and away
      const near = active ? Math.exp(-(((X - mx) / 140) ** 2)) * clamp(1 - Math.abs(my - h * 0.3) / (h * 0.4), 0, 1) : 0;
      push[i] = (push[i] ?? 0) + (near * 40 - (push[i] ?? 0)) * 0.1;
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
        const fold = Math.max(0, Math.sin(X * 0.011 + t * 0.35 + b.ph) * 0.7 + Math.sin(X * 0.031 - t * 0.5 + b.ph * 3) * 0.4 - 0.1) ** 1.5;
        if (fold < 0.01) continue; // gaps between the curtains
        // fine vertical rays
        const ray = 0.55 + 0.45 * Math.sin(X * 0.09 + t * 0.9 + b.ph) * Math.sin(X * 0.037 - t * 0.4);
        const k = clamp(b.a * fold * ray * 1.4 * (1 + flare * 1.2), 0, 1);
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
    const dir = d.vx >= 0 ? 1 : -1;
    const flap = Math.sin(d.ph);
    const s = d.s;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(dir * s, s);
    ctx.rotate(d.vy * 0.004);
    ctx.fillStyle = 'rgba(6,10,12,.88)';
    // tail: a long tapering S
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    const tw = Math.sin(t * 2 + d.ph * 0.3) * 4;
    ctx.quadraticCurveTo(-30, 4 + tw, -52, 1 - tw);
    ctx.quadraticCurveTo(-62, -2 - tw, -70, 2);
    ctx.lineTo(-66, -1);
    ctx.quadraticCurveTo(-56, -4 - tw, -48, -2 - tw * 0.5);
    ctx.quadraticCurveTo(-28, 0 + tw, -10, 3);
    ctx.fill();
    // body
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // neck and head, with horns
    ctx.beginPath();
    ctx.moveTo(10, -3);
    ctx.quadraticCurveTo(20, -7, 26, -6);
    ctx.lineTo(33, -5);
    ctx.lineTo(34, -3);
    ctx.lineTo(27, -2);
    ctx.quadraticCurveTo(20, -1, 11, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(26, -7);
    ctx.lineTo(22, -12);
    ctx.lineTo(28, -7);
    ctx.fill();
    // wings: a membrane between finger bones; the far wing a little behind and darker
    const wing = (far: boolean) => {
      const up = flap * (far ? 0.8 : 1);
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(4, -2);
      ctx.lineTo(12 + up * 2, -14 - up * 22);
      ctx.lineTo(-2 + up * 2, -34 - up * 26 + (far ? 4 : 0));
      ctx.quadraticCurveTo(-6, -22 - up * 14, -10, -18 - up * 10);
      ctx.quadraticCurveTo(-14, -12 - up * 6, -20, -10 - up * 6);
      ctx.quadraticCurveTo(-14, -6, -4, -2);
      ctx.fill();
    };
    ctx.fillStyle = 'rgba(4,7,9,.7)';
    wing(true);
    ctx.fillStyle = 'rgba(6,10,12,.9)';
    wing(false);
    ctx.restore();
  }

  return {
    // soft light and snow: no need for every device pixel
    maxDpr: 1,
    resize(nw, nh) {
      w = nw;
      h = nh;
      paintBack();
      ranges = [
        paintRange(h * 0.6, h * 0.3, 11, '#1c2c30', '#152327', '#7d9395', '#5b7073'),
        paintRange(h * 0.76, h * 0.32, 37, '#131e21', '#0d1618', '#d3e0dd', '#90a5a5'),
      ];
      paintNear();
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
        dragon.vy = -120;
        dragon.vx = Math.sign(dragon.vx || 1) * 260;
      }
    },
    frame({ ctx, t, dt, mouse: m }) {
      if (!back || !near) return;
      shouts = shouts.filter((s) => t - s.t0 < 2.4);
      flare = Math.max(0, flare - dt * 0.8);
      ctx.save();
      if (shake > 0) {
        shake = Math.max(0, shake - dt * 2.2);
        ctx.translate((Math.random() - 0.5) * 14 * shake, (Math.random() - 0.5) * 10 * shake);
      }
      ctx.drawImage(back, 0, 0);
      // the aurora moves slowly: redraw it every other frame
      if ((auroraTick = (auroraTick + 1) % 2) === 0 || shouts.length) drawAurora(t, m.x, m.y, m.active);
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
        dragon = { x: dir > 0 ? -120 : w + 120, y: rand(0.16, 0.32) * h, vx: dir * rand(55, 75) * s, vy: 0, s, ph: 0, hit: 0 };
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
      ctx.drawImage(near, 0, 0); // the mid range with the near ridge on it
      // the tower's window and torch
      const flick = 0.8 + Math.sin(t * 9) * 0.1 + Math.sin(t * 13.7) * 0.08;
      ctx.fillStyle = `rgba(255,180,90,${0.75 * flick})`;
      ctx.fillRect(tower.x - 3 * tower.s, tower.y - 1, 6 * tower.s, 10 * tower.s);
      drawGlow(ctx, tower.x, tower.y + 4 * tower.s, 7 * tower.s * flick, '#ffb060', 0.35);
      ctx.globalAlpha = 1;

      // snow: falls slow, drifts on the wind, stirred by the cursor
      const wind = Math.sin(t * 0.13) * 0.4 + 0.3;
      ctx.fillStyle = '#eef4f2';
      for (const fl of flakes) {
        if (m.active) {
          const dx = fl.x - m.x, dy = fl.y - m.y, d2 = dx * dx + dy * dy;
          if (d2 < 9000) {
            fl.vx += m.vx * 0.015 * fl.z;
            fl.vy += m.vy * 0.015 * fl.z;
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

      // the shout: rings rolling out, and the words
      for (const s of shouts) {
        const age = t - s.t0;
        for (let i = 0; i < 3; i++) {
          const a = age - i * 0.08;
          if (a <= 0) continue;
          const r = a * 700 * (0.85 + i * 0.08);
          const alpha = Math.max(0, 1 - a / 1.1) * (0.35 - i * 0.08) * Math.min(1.6, s.power);
          if (alpha <= 0) continue;
          ctx.strokeStyle = i ? jade : bone;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = (i ? 2 : 5) * s.power;
          ctx.beginPath();
          ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      words = words.filter((wd) => (wd.life -= dt / (wd.big ? 1.8 : 1.2)) > 0);
      ctx.textAlign = 'center';
      for (const wd of words) {
        const k = 1 - wd.life;
        const size = (wd.big ? 64 : 40) * (1 + k * 0.25);
        ctx.font = `700 ${Math.round(size)}px "Cinzel", "Trajan Pro", Georgia, serif`;
        ctx.globalAlpha = Math.min(1, wd.life * 2);
        ctx.shadowColor = jade;
        ctx.shadowBlur = 18;
        ctx.fillStyle = bone;
        ctx.fillText(wd.text, wd.x, wd.y - k * 30);
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    },
  };
}
