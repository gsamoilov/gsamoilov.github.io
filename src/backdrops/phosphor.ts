/**
 * Phosphor (theme id 'lightbulb'): a pixel-art wasteland at night, all in blues (the only warm light is the save
 * point's bulb). Drawn at low resolution and scaled up with hard pixels.
 * - a starry deep-blue sky; a very tall dark tower in the distance, in clear view, with lit windows and a beacon
 * - layered mesas and cliffs, a cracked rocky plain with scattered boulders
 * - clumps of glowing blue phosphor on the ground and cliffs: they pulse, and flare up when the cursor passes
 * - square phosphor specks float up; near the cursor they drift towards it
 * - click: a pixel ring of light runs out across the ground, lighting every clump it touches, plus a burst of specks
 */
import { rand, type Effect } from './kit';

export default function phosphor(colors: string[]): Effect {
  const [cyan, blue] = colors;
  let w = 0, h = 0, S = 4, W = 0, H = 0;
  let low: HTMLCanvasElement | null = null, lc: CanvasRenderingContext2D | null = null;
  let bg: HTMLCanvasElement | null = null;
  let stars: { x: number; y: number; s: number }[] = [];
  let clumps: { x: number; y: number; n: number; seed: number; glow: number }[] = [];
  let specks: { x: number; y: number; vx: number; vy: number }[] = [];
  const waves: { x: number; y: number; r: number }[] = [];
  let tower = { x: 0, top: 0, base: 0 };
  const ground = () => Math.round(H * 0.8);

  /** A skyline of mesas: flat tops in steps, steep sides, with a lit rim along the top. */
  const mesas = (g: CanvasRenderingContext2D, y0: number, amp: number, col: string, rim: string, seed: number) => {
    for (let x = 0; x < W; x++) {
      const n = Math.sin(x * 0.021 + seed) * 0.5 + Math.sin(x * 0.053 + seed * 2.1) * 0.3 + Math.sin(x * 0.13 + seed * 3.3) * 0.2;
      const y = y0 - Math.round(Math.max(0, n + 0.2) * amp / 3) * 3;
      g.fillStyle = col;
      g.fillRect(x, y, 1, H - y);
      g.fillStyle = rim;
      g.fillRect(x, y, 1, 1);
    }
  };

  const build = () => {
    S = w < 700 ? 3 : 4;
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
    // sky in hard bands (pixel-art dithering steps)
    const bands = ['#030820', '#050c28', '#071131', '#09163b', '#0c1c47', '#102454', '#152c62', '#1b3672', '#224183'];
    bands.forEach((c, i) => {
      g.fillStyle = c;
      g.fillRect(0, Math.round((i / bands.length) * H * 0.75), W, H);
    });
    for (let i = 1; i < bands.length; i++) {
      // checker-dither one row above each band edge in the next colour
      const y = Math.round((i / bands.length) * H * 0.75) - 1;
      g.fillStyle = bands[i];
      for (let x = 0; x < W; x += 2) g.fillRect(x, y, 1, 1);
    }
    // the tower: tall and slim, in the open (between the headline and the save point on wide screens)
    tower = { x: Math.round(W * (w > h ? 0.575 : 0.82)), top: Math.round(H * 0.06), base: ground() - Math.round(H * 0.12) };
    const tw = Math.max(6, Math.round(W * 0.018));
    mesas(g, ground() - Math.round(H * 0.14), Math.round(H * 0.14), '#0f2259', '#1d3a85', 1.3);
    for (let y = tower.top; y < tower.base + 4; y++) {
      const k = (y - tower.top) / (tower.base - tower.top);
      const half = Math.round(tw * (0.45 + k * 0.55));
      g.fillStyle = '#050a1e';
      g.fillRect(tower.x - half, y, half * 2, 1);
      g.fillStyle = '#2d5bb8'; // rim light on both edges, so it stands out from the sky
      g.fillRect(tower.x - half, y, 1, 1);
      g.fillStyle = '#1a3577';
      g.fillRect(tower.x + half - 1, y, 1, 1);
    }
    // segment rings and a crown
    g.fillStyle = '#2d5bb8';
    for (let y = tower.top + 14; y < tower.base; y += 16) {
      const half = Math.round(tw * (0.45 + ((y - tower.top) / (tower.base - tower.top)) * 0.55));
      g.fillRect(tower.x - half - 1, y, half * 2 + 2, 1);
    }
    g.fillStyle = '#050a1e';
    g.fillRect(tower.x - tw, tower.top - 2, tw * 2, 3);
    g.fillRect(tower.x - 1, tower.top - 7, 2, 5);
    g.fillStyle = '#2d5bb8';
    g.fillRect(tower.x - tw, tower.top - 2, tw * 2, 1);
    // a few lit windows
    g.fillStyle = '#8fd8ff';
    for (let y = tower.top + 8; y < tower.base - 6; y += 7) if ((y * 7) % 5 !== 0) g.fillRect(tower.x + ((y * 13) % 5) - 2, y, 1, 2);
    // nearer cliffs and the plain
    mesas(g, ground() - Math.round(H * 0.04), Math.round(H * 0.08), '#0b1a4a', '#18307a', 4.1);
    g.fillStyle = '#0c1a46';
    g.fillRect(0, ground(), W, H - ground());
    g.fillStyle = '#122459'; // ground top edge
    g.fillRect(0, ground(), W, 1);
    // cracks and pebbles
    g.fillStyle = '#081236';
    for (let i = 0; i < W / 6; i++) {
      let x = Math.round(rand(0, W)), y = Math.round(rand(ground() + 3, H));
      for (let j = 0; j < 6; j++) {
        g.fillRect(x, y, 1, 1);
        x += Math.random() < 0.5 ? 1 : -1;
        y += Math.random() < 0.6 ? 1 : 0;
      }
    }
    g.fillStyle = '#18306c';
    for (let i = 0; i < W / 4; i++) g.fillRect(Math.round(rand(0, W)), Math.round(rand(ground() + 2, H)), 1, 1);
    // boulders
    for (let i = 0; i < Math.round(W / 40); i++) {
      const bx = Math.round(rand(0, W)), by = Math.round(rand(ground() + 4, H - 4)), r = Math.round(rand(3, 7));
      for (let yy = -r; yy <= 0; yy++)
        for (let xx = -r * 1.4; xx <= r * 1.4; xx++)
          if ((xx / 1.4) ** 2 + yy * yy <= r * r) {
            g.fillStyle = yy < -r * 0.5 && xx < 0 ? '#1d3a7c' : '#12285e';
            g.fillRect(bx + Math.round(xx), by + yy, 1, 1);
          }
    }
  };

  /** A pixel ring (for click waves). */
  const pixelRing = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    const steps = Math.max(12, Math.round(r * 6));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      c.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.45), 1, 1);
    }
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      build();
      stars = Array.from({ length: Math.round(W * H * 0.004) }, () => ({ x: Math.round(rand(0, W)), y: Math.round(rand(0, H * 0.6)), s: rand(0, 6) }));
      clumps = Array.from({ length: Math.round(W / 9) }, () => ({ x: Math.round(rand(0, W)), y: Math.round(rand(ground() + 1, H - 2)), n: Math.round(rand(2, 6)), seed: rand(0, 10), glow: 0 }));
      // a few up on the cliff edges too
      for (let i = 0; i < W / 40; i++) clumps.push({ x: Math.round(rand(0, W)), y: ground() - Math.round(rand(2, H * 0.06)), n: Math.round(rand(2, 4)), seed: rand(0, 10), glow: 0 });
      specks = Array.from({ length: 30 }, () => ({ x: rand(0, W), y: rand(H * 0.3, H), vx: 0, vy: -rand(0.04, 0.12) }));
    },
    click(x, y) {
      waves.push({ x: x / S, y: y / S, r: 0 });
      for (let i = 0; i < 14; i++) {
        const a = rand(0, Math.PI * 2), sp = rand(0.3, 1);
        specks.push({ x: x / S, y: y / S, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
      }
    },
    frame({ ctx, t, mouse: m }) {
      if (!lc || !low || !bg) return;
      const c = lc;
      c.drawImage(bg, 0, 0);
      const mx = m.x / S, my = m.y / S;
      // stars (a few twinkle)
      for (const s of stars) {
        const a = Math.sin(t * 1.3 + s.s * 3);
        c.fillStyle = a > 0.6 ? '#ffffff' : '#7f9bd6';
        c.fillRect(s.x, s.y, 1, 1);
      }
      // the tower's beacon: a pulsing square glow with a short cross flare
      const pulse = 0.6 + Math.sin(t * 1.2) * 0.4;
      c.globalAlpha = 0.25 * pulse;
      c.fillStyle = cyan;
      c.fillRect(tower.x - 5, tower.top - 12, 10, 10);
      c.globalAlpha = 0.6 * pulse;
      c.fillRect(tower.x - 3, tower.top - 10, 6, 6);
      c.globalAlpha = 1;
      c.fillStyle = '#e8fbff';
      c.fillRect(tower.x - 1, tower.top - 8, 2, 2);
      c.globalAlpha = 0.5 * pulse;
      c.fillRect(tower.x - 9, tower.top - 7, 18, 1);
      c.fillRect(tower.x, tower.top - 16, 1, 18);
      c.globalAlpha = 1;

      for (const wv of waves) wv.r += 1.6;
      for (let i = waves.length - 1; i >= 0; i--) if (waves[i].r > Math.max(W, H)) waves.splice(i, 1);

      // phosphor clumps
      for (const p of clumps) {
        const near = m.active ? Math.max(0, 1 - Math.hypot(mx - p.x, (my - p.y) * 1.6) / 30) : 0;
        let hit = 0;
        for (const wv of waves) {
          const d = Math.abs(Math.hypot(p.x - wv.x, (p.y - wv.y) / 0.45) - wv.r);
          if (d < 8) hit = Math.max(hit, 1 - d / 8);
        }
        p.glow += (Math.max(near, hit) - p.glow) * 0.12;
        const lvl = 0.45 + Math.sin(t * 1.4 + p.seed) * 0.2 + p.glow * 0.6;
        // halo
        c.globalAlpha = Math.min(0.5, lvl * 0.3);
        c.fillStyle = blue;
        c.fillRect(p.x - 2, p.y - 3, p.n + 4, 4);
        // glowing pixels
        c.globalAlpha = Math.min(1, lvl);
        c.fillStyle = cyan;
        for (let i = 0; i < p.n; i++) c.fillRect(p.x + i, p.y - ((i * 7 + Math.floor(p.seed)) % 3 === 0 ? 2 : 1), 1, 1);
        if (p.glow > 0.4) {
          c.fillStyle = '#e8fbff';
          c.fillRect(p.x + Math.floor(p.n / 2), p.y - 2, 1, 1);
        }
      }
      c.globalAlpha = 1;

      // click waves
      for (const wv of waves) {
        c.globalAlpha = Math.max(0, 1 - wv.r / Math.max(W, H) * 1.5);
        c.fillStyle = cyan;
        pixelRing(c, wv.x, wv.y, wv.r);
      }
      c.globalAlpha = 1;

      // floating specks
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
          if (specks.length > 30) {
            specks.splice(i, 1);
            continue;
          }
          Object.assign(s, { y: H + 2, x: rand(0, W), vx: 0, vy: -rand(0.04, 0.12) });
        }
        c.globalAlpha = 0.55 + Math.sin(t * 3 + i) * 0.35;
        c.fillStyle = cyan;
        c.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
      }
      c.globalAlpha = 1;

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(low, 0, 0, W * S, H * S);
      ctx.imageSmoothingEnabled = true;
    },
  };
}
