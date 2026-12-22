/**
 * Phosphor (theme id 'lightbulb'): a pixel-art night on a barren violet hill (the only warm light is the save
 * point's bulb). Drawn at low resolution and scaled up with hard pixels.
 * - a near-black violet sky with a few faint stars
 * - the tower: a pale beam of light rising from behind the hill forever, thin at the top, bright at its foot
 * - a big rounded purple hill with craters, a lit crest, and a crowd of little spires at the beam's foot
 * - glowing phosphor specks on the ground: they pulse, and flare up when the cursor passes
 * - square specks float up; near the cursor they drift towards it
 * - click: a pixel ring of light runs out across the ground, lighting every speck it touches
 */
import { artPixel, badgeEvent, rand, type Effect } from './kit';

export default function phosphor(colors: string[]): Effect {
  const [glowCol, deep] = colors;
  let w = 0, h = 0, S = 4, W = 0, H = 0;
  let low: HTMLCanvasElement | null = null, lc: CanvasRenderingContext2D | null = null;
  let bg: HTMLCanvasElement | null = null;
  let stars: { x: number; y: number; s: number }[] = [];
  let clumps: { x: number; y: number; n: number; seed: number; glow: number }[] = [];
  let specks: { x: number; y: number; vx: number; vy: number }[] = [];
  let pops: { x: number; y: number; age: number }[] = [];
  const waves: { x: number; y: number; r: number }[] = [];
  let beam = { x: 0, foot: 0, wide: 0 };
  let inBeam = 0;
  /** The hill's top edge (a broad dome, highest to the right of centre). */
  const crest = (x: number) => Math.round(H * 0.72 - Math.cos((x / W - 0.62) * 2.4) * H * 0.1 + Math.sin(x * 0.05) * 1.5);

  const build = () => {
    S = artPixel('phosphor', w, h);
    W = Math.ceil(w / S);
    H = Math.ceil(h / S);
    low = document.createElement('canvas');
    low.width = W;
    low.height = H;
    lc = low.getContext('2d')!;
    bg = document.createElement('canvas');
    bg.width = W;
    bg.height = H;
    const g = bg.getContext('2d')!;
    // sky in hard bands, checker-dithered at each edge
    const bands = ['#07040d', '#0a0612', '#0d0817', '#110a1e', '#150c25', '#1a0f2d'];
    const bandY = (i: number) => Math.round((i / bands.length) * H * 0.72);
    bands.forEach((c, i) => {
      g.fillStyle = c;
      g.fillRect(0, bandY(i), W, H);
    });
    for (let i = 1; i < bands.length; i++) {
      g.fillStyle = bands[i];
      for (let x = 0; x < W; x += 2) g.fillRect(x, bandY(i) - 1, 1, 1);
    }

    // drifts of far-off stars and violet dust, dithered so it stays pixel art
    for (let y = 0; y < H * 0.7; y++) for (let x = 0; x < W; x++) {
      const v = Math.exp(-(((y - H * 0.3 - (x - W * 0.4) * 0.28 + Math.sin(x * 0.06) * H * 0.05) / (H * 0.13)) ** 2)) * (0.6 + 0.4 * Math.sin(x * 0.045 + Math.sin(y * 0.09) * 2));
      const d = ((x & 1) * 2 + (y & 1) * 3) % 4;
      if (v * 4.2 - 0.9 > d) (g.fillStyle = v > 0.8 && d < 2 ? '#2f1d52' : '#1f1339'), g.fillRect(x, y, 1, 1);
      if (Math.random() < 0.004 + v * 0.02) (g.fillStyle = ['#544883', '#3c3366', '#8f86c4'][Math.floor(rand(0, 3))]), g.fillRect(x, y, 1, 1);
    }
    // two far ridges, paler towards the light
    for (const [off, amp, c, edge] of [[0.1, 0.05, '#1c1240', '#33276a'], [0.045, 0.035, '#261a56', '#44368a']] as [number, number, string, string][]) for (let x = 0; x < W; x++) {
      const y = Math.round(crest(x) - H * off - (Math.abs(Math.sin(x * 0.035 + off * 90)) * 0.7 + Math.abs(Math.sin(x * 0.11 + off * 50)) * 0.3) * H * amp + H * 0.02);
      g.fillStyle = c;
      g.fillRect(x, y, 1, H - y);
      g.fillStyle = edge;
      g.fillRect(x, y, 1, 1);
    }

    // the beam: from the very top down to the crest, widening and brightening as it falls
    beam = { x: Math.round(W * (w > h ? 0.57 : 0.72)), foot: 0, wide: Math.max(6, Math.round(W * 0.026)) };
    beam.foot = crest(beam.x) + 2;
    const shades = ['#1b1438', '#251c4c', '#30265f', '#3d3374', '#4c438a', '#5e56a1', '#736db8', '#8b87cc', '#a6a3de', '#c4c2ee', '#e0dffa'];
    for (let y = 0; y < beam.foot; y++) {
      const k = y / beam.foot;
      const half = Math.max(0.5, ((0.12 + Math.pow(k, 1.6) * 0.88) * beam.wide) / 2);
      // pale all the way up, brightest at the foot
      const idx = Math.min(shades.length - 1, 4 + Math.floor(Math.pow(k, 1.3) * (shades.length - 4)));
      for (let x = Math.floor(-half); x < Math.ceil(half); x++) {
        const edge = Math.abs(x + 0.5) > half - 1;
        const s = edge ? Math.max(0, idx - 2) : (x + y) % 2 && idx < shades.length - 1 ? idx + 1 : idx;
        g.fillStyle = shades[s];
        g.fillRect(beam.x + x, y, 1, 1);
      }
    }
    // a soft halo round the bottom of the beam
    const halo = g.createRadialGradient(beam.x, beam.foot, 0, beam.x, beam.foot, H * 0.22);
    halo.addColorStop(0, 'rgba(150,140,230,0.28)');
    halo.addColorStop(1, 'rgba(150,140,230,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, W, H);

    // little spires crowding the beam's foot (behind the crest)
    for (let i = -14; i <= 14; i++) {
      if (!i) continue;
      const sx = beam.x + i * 2 + Math.round(Math.sin(i * 7));
      const sh = Math.round((2 + Math.abs(Math.sin(i * 3.1)) * 5) * (1 - Math.abs(i) / 18));
      g.fillStyle = '#3a2f7a';
      g.fillRect(sx, crest(sx) - sh, 1, sh + 2);
      g.fillStyle = '#6b62b8';
      g.fillRect(sx, crest(sx) - sh, 1, 1);
    }

    // the hill, in bands getting darker further down
    const hill = ['#3b2d8f', '#33277f', '#2c2271', '#261d63', '#201856'];
    for (let x = 0; x < W; x++) {
      const top = crest(x);
      for (let b = 0; b < hill.length; b++) {
        const y0 = top + Math.round(((H - top) * b) / hill.length);
        g.fillStyle = hill[b];
        g.fillRect(x, y0, 1, H - y0);
      }
      g.fillStyle = '#5b4bc0'; // lit crest
      g.fillRect(x, top, 1, 1);
    }
    // the beam's light pooling on the ground round its foot, in dithered steps
    for (let y = crest(beam.x); y < H; y++) for (let x = 0; x < W; x++) {
      if (y <= crest(x)) continue;
      const v = 1 - Math.hypot((x - beam.x) / (W * 0.3), (y - beam.foot) / (H * 0.2)), d = (((x & 1) * 2 + (y & 1) * 3) % 4) / 4;
      if (v <= 0) continue;
      const lv = Math.floor(v * 4 + d - 0.3);
      if (lv > 0) (g.fillStyle = ['#4336a0', '#5445b8', '#6e60cf', '#9d92e8'][Math.min(3, lv - 1)]), g.fillRect(x, y, 1, 1);
    }
    g.fillStyle = '#4a3ba6'; // speckle
    for (let i = 0; i < W / 2; i++) {
      const x = Math.round(rand(0, W));
      g.fillRect(x, Math.round(rand(crest(x) + 3, H)), 1, 1);
    }
    // craters: dark bowls with a lit lower rim
    for (let i = 0; i < Math.round(W / 22); i++) {
      const cx = Math.round(rand(0, W));
      const cy = Math.round(rand(crest(cx) + 6, H - 3));
      const rx = Math.max(3, Math.round(rand(4, 14) * (0.6 + (cy - crest(cx)) / (H - crest(cx))))), ry = Math.max(2, Math.round(rx * 0.32));
      for (let yy = -ry; yy <= ry; yy++)
        for (let xx = -rx; xx <= rx; xx++) {
          const d = (xx / rx) ** 2 + (yy / ry) ** 2;
          if (d > 1) continue;
          g.fillStyle = d > 0.62 ? (yy > 0 ? '#5444b0' : '#1a1348') : '#1f1752';
          g.fillRect(cx + xx, cy + yy, 1, 1);
        }
    }
  };

  /** A pixel ring (for click waves), squashed to lie on the ground. */
  const pixelRing = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    const steps = Math.max(12, Math.round(r * 6));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      c.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.45), 1, 1);
    }
  };

  return {
    maxDpr: 1,
    resize(nw, nh) {
      w = nw;
      h = nh;
      build();
      stars = Array.from({ length: Math.round(W * H * 0.0015) }, () => ({ x: Math.round(rand(0, W)), y: Math.round(rand(0, H * 0.55)), s: rand(0, 6) }));
      clumps = Array.from({ length: Math.round(W / 12) }, () => {
        const x = Math.round(rand(0, W));
        return { x, y: Math.round(rand(crest(x) + 3, H - 2)), n: Math.round(rand(1, 4)), seed: rand(0, 10), glow: 0 };
      });
      specks = Array.from({ length: 24 }, () => ({ x: rand(0, W), y: rand(H * 0.3, H), vx: 0, vy: -rand(0.04, 0.12) }));
    },
    click(x, y) {
      waves.push({ x: x / S, y: y / S, r: 0 });
      pops.push({ x: Math.round(x / S), y: Math.round(y / S), age: 0 });
      for (let i = 0; i < 14; i++) {
        const a = rand(0, Math.PI * 2), sp = rand(0.3, 1);
        specks.push({ x: x / S, y: y / S, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
      }
    },
    frame({ ctx, t, dt, mouse: m, home }) {
      if (!lc || !low || !bg) return;
      const c = lc;
      c.drawImage(bg, 0, 0);
      const mx = m.x / S, my = m.y / S;
      // drawn to the light: keep the cursor in the beam for six seconds
      inBeam = home && m.active && Math.abs(mx - beam.x) <= Math.max(3, beam.wide / 2) && my < beam.foot ? inBeam + dt : 0;
      if (inBeam > 6) (inBeam = -1e9), badgeEvent('moth');
      for (const s of stars) {
        c.fillStyle = Math.sin(t * 1.3 + s.s * 3) > 0.7 ? '#cfc8ff' : '#3c3366';
        c.fillRect(s.x, s.y, 1, 1);
      }
      // the beam's bright core shimmers a little
      c.globalAlpha = 0.25 + Math.sin(t * 1.7) * 0.12;
      c.fillStyle = '#f2f0ff';
      c.fillRect(beam.x - 1, beam.foot - Math.round(H * 0.25), 2, Math.round(H * 0.25));
      c.globalAlpha = 1;

      for (const wv of waves) wv.r += 1.6;
      for (let i = waves.length - 1; i >= 0; i--) if (waves[i].r > Math.max(W, H)) waves.splice(i, 1);

      for (const p of clumps) {
        const near = m.active ? Math.max(0, 1 - Math.hypot(mx - p.x, (my - p.y) * 1.6) / 30) : 0;
        let hit = 0;
        for (const wv of waves) {
          const d = Math.abs(Math.hypot(p.x - wv.x, (p.y - wv.y) / 0.45) - wv.r);
          if (d < 8) hit = Math.max(hit, 1 - d / 8);
        }
        p.glow += (Math.max(near, hit) - p.glow) * 0.12;
        const lvl = 0.4 + Math.sin(t * 1.4 + p.seed) * 0.2 + p.glow * 0.6;
        c.globalAlpha = Math.min(0.45, lvl * 0.3);
        c.fillStyle = deep;
        c.fillRect(p.x - 2, p.y - 2, p.n + 4, 3);
        c.globalAlpha = Math.min(1, lvl);
        c.fillStyle = glowCol;
        for (let i = 0; i < p.n; i++) c.fillRect(p.x + i, p.y - ((i * 7 + Math.floor(p.seed)) % 3 === 0 ? 1 : 0), 1, 1);
        if (p.glow > 0.4) {
          c.fillStyle = '#ffffff';
          c.fillRect(p.x + Math.floor(p.n / 2), p.y - 1, 1, 1);
        }
      }
      c.globalAlpha = 1;

      for (const wv of waves) {
        c.globalAlpha = Math.max(0, 1 - (wv.r / Math.max(W, H)) * 1.5);
        c.fillStyle = glowCol;
        pixelRing(c, wv.x, wv.y, wv.r);
        // echoes behind it, fewer and fewer lit pixels
        c.fillStyle = deep;
        for (const [back, step] of [[2, 2], [4, 3], [7, 5]]) {
          const r = wv.r - back, n = Math.max(12, Math.round(r * 6));
          if (r > 1) for (let i = Math.floor(wv.r) % step; i < n; i += step) c.fillRect(Math.round(wv.x + Math.cos((i / n) * Math.PI * 2) * r), Math.round(wv.y + Math.sin((i / n) * Math.PI * 2) * r * 0.45), 1, 1);
        }
      }
      // at the spot: a thread of light stands up, thins and lets go of its top
      for (const q of pops) {
        q.age += dt * 1.5;
        const k = Math.min(1, q.age), up = Math.round(34 * (1 - (1 - k) ** 3)), low = Math.round(34 * k * k);
        c.globalAlpha = 1 - k * k;
        for (let y = low; y < up; y++) {
          if (y / 34 + k > 1.1 && (y + Math.floor(t * 20)) % 2) continue;
          c.fillStyle = y < up * 0.55 ? '#ffffff' : glowCol;
          c.fillRect(q.x, q.y - y, 1, 1);
          if (k < 0.35 && y < up * 0.5) (c.fillStyle = glowCol), c.fillRect(q.x - 1, q.y - y, 3, 1);
        }
        const e = Math.round((1 - k) * 5);
        c.fillStyle = '#ffffff';
        c.fillRect(q.x - e, q.y, e * 2 + 1, 1);
      }
      pops = pops.filter((q) => q.age < 1);
      c.globalAlpha = 1;

      for (let i = specks.length - 1; i >= 0; i--) {
        const s = specks[i];
        if (m.active) {
          const d = Math.hypot(mx - s.x, my - s.y);
          if (d < 45 && d > 0.5) {
            s.vx += ((mx - s.x) / d) * 0.006;
            s.vy += ((my - s.y) / d) * 0.006;
          }
        }
        s.vx *= 0.97;
        s.vy = s.vy * 0.97 - 0.002;
        s.x += s.vx + Math.sin(t + i) * 0.03;
        s.y += s.vy;
        if (s.y < -3) {
          if (specks.length > 24) {
            specks.splice(i, 1);
            continue;
          }
          Object.assign(s, { y: H + 2, x: rand(0, W), vx: 0, vy: -rand(0.04, 0.12) });
        }
        c.globalAlpha = 0.5 + Math.sin(t * 3 + i) * 0.35;
        c.fillStyle = glowCol;
        c.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
      }
      c.globalAlpha = 1;

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(low, 0, 0, W * S, H * S);
      ctx.imageSmoothingEnabled = true;
    },
  };
}
