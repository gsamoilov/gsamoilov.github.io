/**
 * Sunlit Realm: a secret theme (found by visiting /go signed in); also the /go page's theme. Golden-hour meadows in a mythic land (dusk blue sky, warm gold light, green).
 * - a big sky going from deep blue to gold, a low sun with soft rays, drifting clouds
 * - snowy mountains far away with a tall waterfall; two floating islands that bob slowly
 *   (layered rock, hanging roots and vines, a tree, flowers, a broken column, a waterfall falling into mist)
 * - rolling meadow hills (with parallax), broken stone pillars and rubble stuck in the ground at angles
 * - long grass in front that sways and parts around your finger/cursor
 * - golden motes drifting in the air (they're drawn towards you); birds gliding past now and then
 * - tap: a burst of golden light, and birds lift out of the grass
 * Works with touch.
 */
import { badgeCount, bit, cumulus, drawGlow, drawRing, drawStreak, hexA, layer, mountain, put, rand, stepBits, type Bit, type Effect, type Layer } from './kit';

interface Bird { x: number; y: number; vx: number; vy: number; flap: number; wait: number; layer: number; s: number }
/** Where a pillar stands (layer coordinates), so birds can burst out from behind it. */
interface Spot { x: number; base: number; hgt: number; wid: number; lean: number; layer: number }

export default function realm(colors: string[]): Effect {
  const [gold, green] = colors;
  let w = 0, h = 0, k = 1;
  let sky: Layer | null = null, rays: Layer | null = null;
  let layers: { c: Layer; depth: number }[] = [];
  let clouds: { x: number; y: number; img: Layer; v: number }[] = [];
  let grass: { x: number; hgt: number; seed: number; bend: number; c: string }[] = [];
  let motes: { x: number; y: number; vx: number; vy: number; s: number; life: number }[] = [];
  let birds: Bird[] = [];
  let spots: Spot[] = [];
  let leaves: Bit[] = [];
  let rings: { x: number; y: number; r: number }[] = [];
  let nextFlock = rand(4, 9);
  const BLADES = ['#1f4c2e', '#2f6a37', '#58933f', '#a4c659']; // back to front, dark to sunlit
  const PAD = 40; // parallax margin each side
  // the floating islands are painted once (they're detailed) and only bob; the water is animated
  let isles: { c: Layer; ox: number; oy: number; fall: { x: number; y: number } ; s: number }[] = [];
  const ihash = (n: number) => {
    const v = Math.sin(n * 127.1) * 43758.5453;
    return v - Math.floor(v);
  };

  /** One floating island, drawn around (ox, oy) on its own canvas: s is its scale. */
  function paintIsle(s: number, seed: number) {
    const W = Math.ceil(170 * s), H = Math.ceil(190 * s), ox = W / 2, oy = 60 * s;
    const c = layer(W, H, () => {});
    const g = c.getContext('2d')!;
    const R = 58 * s; // half-width of the top
    // the rock underneath: a jagged cone, lit on the left, in shadow on the right, with strata
    const under: [number, number][] = [];
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = -R + u * R * 2;
      const depth = (1 - Math.abs(u - 0.45) * 2) ** 0.8 * 105 * s; // deepest a little left of centre
      under.push([x, depth * (0.75 + ihash(seed + i) * 0.35) + 6 * s]);
    }
    const shape = () => {
      g.beginPath();
      g.moveTo(ox - R, oy);
      for (const [x, y] of under) g.lineTo(ox + x, oy + y);
      g.lineTo(ox + R, oy);
      g.closePath();
    };
    const rock = g.createLinearGradient(ox - R, 0, ox + R, 0);
    rock.addColorStop(0, '#a08a6c');
    rock.addColorStop(0.45, '#7e6a54');
    rock.addColorStop(1, '#4e4034');
    g.fillStyle = rock;
    shape();
    g.fill();
    g.save();
    shape();
    g.clip();
    // strata: wavy darker bands
    for (let b = 0; b < 6; b++) {
      const y0 = oy + (10 + b * 15) * s;
      g.fillStyle = b % 2 ? 'rgba(40,28,18,.16)' : 'rgba(255,230,190,.07)';
      g.beginPath();
      g.moveTo(ox - R, y0);
      for (let x = -R; x <= R; x += 6 * s) g.lineTo(ox + x, y0 + Math.sin(x * 0.08 / s + b + seed) * 3 * s);
      g.lineTo(ox + R, y0 + 7 * s);
      for (let x = R; x >= -R; x -= 6 * s) g.lineTo(ox + x, y0 + 7 * s + Math.sin(x * 0.07 / s + b * 2 + seed) * 3 * s);
      g.closePath();
      g.fill();
    }
    // facets: a few cracks running down
    g.strokeStyle = 'rgba(30,20,14,.35)';
    g.lineWidth = Math.max(1, 1.2 * s);
    for (let i = 0; i < 5; i++) {
      const x = -R * 0.8 + ihash(seed * 3 + i) * R * 1.6;
      g.beginPath();
      g.moveTo(ox + x, oy + 8 * s);
      g.lineTo(ox + x + (ihash(i + seed) - 0.5) * 14 * s, oy + (30 + ihash(i * 2 + seed) * 40) * s);
      g.lineTo(ox + x * 0.6, oy + (60 + ihash(i * 5 + seed) * 30) * s);
      g.stroke();
    }
    // warm light catching the left edge
    const lit = g.createLinearGradient(ox - R, 0, ox - R * 0.3, 0);
    lit.addColorStop(0, 'rgba(255,214,140,.35)');
    lit.addColorStop(1, 'rgba(255,214,140,0)');
    g.fillStyle = lit;
    g.fillRect(ox - R, oy, R, 120 * s);
    g.restore();
    // a dark lip of soil under the grass
    g.fillStyle = '#4a3626';
    g.beginPath();
    g.ellipse(ox, oy + 4 * s, R * 1.0, 9 * s, 0, 0, Math.PI * 2);
    g.fill();
    // roots and vines hanging off the rim
    for (let i = 0; i < 11; i++) {
      const x = -R * 0.9 + (i / 10) * R * 1.8 + (ihash(seed + i * 7) - 0.5) * 8 * s;
      const len = (12 + ihash(seed * 5 + i) * 38) * s;
      const vine = ihash(i * 3.3 + seed) > 0.45;
      g.strokeStyle = vine ? '#4f8a3c' : '#5a4230';
      g.lineWidth = Math.max(1, (vine ? 1.6 : 1.3) * s);
      g.beginPath();
      g.moveTo(ox + x, oy + 6 * s);
      g.bezierCurveTo(ox + x + 4 * s, oy + len * 0.4, ox + x - 4 * s, oy + len * 0.7, ox + x + 1 * s, oy + len);
      g.stroke();
      if (vine) {
        g.fillStyle = '#6fae4e';
        for (let j = 1; j < 4; j++) {
          const yy = oy + (len * j) / 4;
          g.beginPath();
          g.ellipse(ox + x + (j % 2 ? 2.5 : -2.5) * s, yy, 2.4 * s, 1.4 * s, j % 2 ? 0.5 : -0.5, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    // the grass top: a lumpy mound, lighter on the sunny side, tufts over the edge
    const top = g.createLinearGradient(ox - R, 0, ox + R, 0);
    top.addColorStop(0, '#a7d46c');
    top.addColorStop(0.6, '#86b860');
    top.addColorStop(1, '#5f9448');
    g.fillStyle = top;
    g.beginPath();
    g.moveTo(ox - R - 3 * s, oy + 2 * s);
    for (let x = -R; x <= R; x += 4 * s) {
      const hump = Math.sqrt(Math.max(0, 1 - (x / R) ** 2)) * 7 * s + Math.sin(x * 0.2 / s + seed) * 1.5 * s;
      g.lineTo(ox + x, oy - hump);
    }
    g.lineTo(ox + R + 3 * s, oy + 2 * s);
    for (let x = R; x >= -R; x -= 5 * s) g.lineTo(ox + x, oy + 4 * s + (ihash(x + seed) > 0.6 ? 3 * s : 0));
    g.closePath();
    g.fill();
    g.strokeStyle = '#c2e48a';
    g.lineWidth = Math.max(1, s);
    for (let x = -R; x < R; x += 3 * s) {
      const hump = Math.sqrt(Math.max(0, 1 - (x / R) ** 2)) * 7 * s;
      g.beginPath();
      g.moveTo(ox + x, oy - hump + 1 * s);
      g.lineTo(ox + x + (ihash(x * 1.3 + seed) - 0.5) * 3 * s, oy - hump - (2 + ihash(x + seed * 2) * 4) * s);
      g.stroke();
    }
    // a round little tree
    const tx = ox - R * 0.42, ty = oy - 6 * s;
    g.strokeStyle = '#5a4230';
    g.lineWidth = 3 * s;
    g.beginPath();
    g.moveTo(tx, ty + 2 * s);
    g.quadraticCurveTo(tx + 2 * s, ty - 14 * s, tx - 1 * s, ty - 24 * s);
    g.stroke();
    for (const [dx, dy, r, col] of [[0, -32, 13, '#4f8f45'], [-9, -26, 9, '#4a8640'], [9, -27, 10, '#5b9c4c'], [-3, -38, 8, '#6cae54'], [4, -34, 6, '#86c464']] as const) {
      g.fillStyle = col;
      g.beginPath();
      g.arc(tx + dx * s, ty + dy * s, r * s, 0, Math.PI * 2);
      g.fill();
    }
    // a few bushes and flowers
    for (const bx of [-0.1, 0.7, 0.85]) {
      g.fillStyle = '#4c8a40';
      g.beginPath();
      g.arc(ox + bx * R, oy - 4 * s, 5 * s, Math.PI, 0);
      g.fill();
    }
    for (let i = 0; i < 9; i++) {
      const x = -R * 0.85 + ihash(seed * 9 + i) * R * 1.7;
      g.fillStyle = ['#fff3c4', '#ffd27a', '#f5a3b8'][i % 3];
      g.fillRect(ox + x, oy - (3 + ihash(i + seed) * 4) * s, 1.8 * s, 1.8 * s);
    }
    // the broken column: fluted, with a capital, snapped off at a slant
    const px = ox + R * 0.3, ph = 34 * s, pw = 10 * s;
    g.fillStyle = '#e6dcc4';
    g.beginPath();
    g.moveTo(px - pw / 2, oy - 2 * s);
    g.lineTo(px - pw / 2, oy - ph);
    g.lineTo(px - pw * 0.1, oy - ph - 4 * s);
    g.lineTo(px + pw * 0.15, oy - ph + 2 * s);
    g.lineTo(px + pw / 2, oy - ph - 1 * s);
    g.lineTo(px + pw / 2, oy - 2 * s);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(80,60,40,.22)';
    g.fillRect(px + pw * 0.1, oy - ph, pw * 0.4, ph - 2 * s);
    g.strokeStyle = 'rgba(120,100,70,.35)';
    g.lineWidth = Math.max(1, 0.8 * s);
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(px + i * pw * 0.25, oy - 3 * s);
      g.lineTo(px + i * pw * 0.25, oy - ph + 3 * s);
      g.stroke();
    }
    g.fillStyle = '#d8ccb0';
    g.fillRect(px - pw * 0.75, oy - 4 * s, pw * 1.5, 4 * s); // the base
    // a fallen drum of the column on the grass
    g.fillStyle = '#ddd2b8';
    g.beginPath();
    g.ellipse(px + 17 * s, oy - 3 * s, 6 * s, 3.2 * s, 0.2, 0, Math.PI * 2);
    g.fill();
    // ivy up the column
    g.fillStyle = '#5b9c4c';
    for (let j = 0; j < 5; j++) {
      g.beginPath();
      g.arc(px - pw * 0.3 + Math.sin(j * 1.7) * 3 * s, oy - 6 * s - j * 5 * s, 2 * s, 0, Math.PI * 2);
      g.fill();
    }
    return { c, ox, oy, fall: { x: -R * 0.72, y: 2 * s }, s };
  }

  const horizon = () => h * 0.58;

  const canvas = () => {
    const c = layer(w + PAD * 2, h, () => {});
    return [c, c.getContext('2d')!] as const;
  };

  /** A broken stone column stuck in the ground at an angle, with a mound of earth round its foot. */
  const pillar = (g: CanvasRenderingContext2D, x: number, base: number, hgt: number, wid: number, lean: number, ground: string, seed: number) => {
    // its long evening shadow, falling away from the sun
    g.fillStyle = 'rgba(24,48,40,.3)';
    g.beginPath();
    g.moveTo(x - wid * 0.5, base + 2);
    g.lineTo(x + wid * 0.6, base + 2);
    g.lineTo(x + hgt * 1.25, base + hgt * 0.3);
    g.lineTo(x + hgt * 1.15, base + hgt * 0.36);
    g.fill();
    g.save();
    g.translate(x, base);
    g.rotate(lean);
    // shaft: lit face and shadowed side
    const top = -hgt;
    const round = g.createLinearGradient(-wid / 2, 0, wid / 2, 0);
    for (const [k, c] of [[0, '#fff0cc'], [0.25, '#e2d5b6'], [0.65, '#a89c8c'], [1, '#6d6672']] as [number, string][]) round.addColorStop(k, c);
    g.fillStyle = round;
    g.beginPath();
    g.moveTo(-wid / 2, 8);
    g.lineTo(-wid / 2, top + wid * 0.3);
    // a jagged snapped-off top
    const n = 5;
    for (let i = 0; i <= n; i++) g.lineTo(-wid / 2 + (wid * i) / n, top + (Math.sin(seed * 7 + i * 2.3) * 0.5 + 0.5) * wid * 0.7);
    g.lineTo(wid / 2, 8);
    g.closePath();
    g.fill();
    // flutes
    g.strokeStyle = 'rgba(90,80,70,0.35)';
    g.lineWidth = Math.max(1, wid * 0.05);
    for (const f of [-0.32, -0.16, 0, 0.16, 0.32]) {
      g.beginPath();
      g.moveTo(wid * f, 8);
      g.lineTo(wid * f, top + wid * 0.9);
      g.stroke();
    }
    // a band near the bottom, cracks, moss
    g.fillStyle = '#b8ae96';
    g.fillRect(-wid / 2 - 2, -hgt * 0.18, wid + 4, Math.max(3, wid * 0.14));
    g.strokeStyle = 'rgba(60,50,45,0.5)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-wid * 0.1, top + wid);
    g.lineTo(wid * 0.05, top + wid * 1.6);
    g.lineTo(-wid * 0.08, top + wid * 2.2);
    g.stroke();
    g.fillStyle = 'rgba(110,150,70,0.75)';
    g.beginPath();
    g.ellipse(-wid * 0.2, -hgt * 0.35, wid * 0.28, wid * 0.5, 0.3, 0, Math.PI * 2);
    g.fill();
    // warm rim light on the sun side
    g.fillStyle = 'rgba(255,220,150,0.35)';
    g.fillRect(-wid / 2, top + wid * 0.6, wid * 0.12, hgt - wid * 0.6);
    g.restore();
    // the ground heaped round its foot
    g.fillStyle = ground;
    g.beginPath();
    g.ellipse(x, base + 4, wid * 1.3, wid * 0.4, 0, 0, Math.PI * 2);
    g.fill();
  };

  /** A tumbled block of stone. */
  const rubble = (g: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.fillStyle = '#bdb39c';
    g.fillRect(-s, -s * 0.6, s * 2, s * 1.2);
    g.fillStyle = 'rgba(70,60,80,0.35)';
    g.fillRect(-s, s * 0.15, s * 2, s * 0.45);
    g.fillStyle = 'rgba(110,150,70,0.6)';
    g.fillRect(-s, -s * 0.6, s * 0.9, s * 0.25);
    g.restore();
  };

  /** A rolling hill line across the layer. */
  const hill = (g: CanvasRenderingContext2D, y0: number, amp: number, f: number, ph: number, top: string, bot: string) => {
    const gr = g.createLinearGradient(0, y0 - amp, 0, h);
    gr.addColorStop(0, top);
    gr.addColorStop(1, bot);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w + PAD * 2 + 10; x += 10) g.lineTo(x, y0 - Math.sin(x * f + ph) * amp - Math.sin(x * f * 2.7 + ph * 2) * amp * 0.3);
    g.lineTo(w + PAD * 2, h);
    g.closePath();
    g.fill();
  };
  const hillY = (x: number, y0: number, amp: number, f: number, ph: number) => y0 - Math.sin(x * f + ph) * amp - Math.sin(x * f * 2.7 + ph * 2) * amp * 0.3;

  /** Meadow on a hill: mottled light and shade, then a great many short blades and specks of flowers. */
  const meadow = (g: CanvasRenderingContext2D, yAt: (x: number) => number, n: number, size: number, tones: string[], deep: number) => {
    const W = w + PAD * 2;
    for (let i = 0; i < 26; i++) {
      const x = rand(0, W), y = yAt(x) + rand(0.1, 1) * deep, R = rand(60, 200);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, R), lit = i % 2;
      gr.addColorStop(0, lit ? 'rgba(236,224,120,.24)' : 'rgba(24,66,50,.24)');
      gr.addColorStop(1, lit ? 'rgba(236,224,120,0)' : 'rgba(24,66,50,0)');
      g.save();
      g.beginPath();
      g.moveTo(0, h);
      for (let q = 0; q <= W; q += 20) g.lineTo(q, yAt(q));
      g.lineTo(W, h);
      g.clip();
      g.translate(x, y);
      g.scale(1, 0.22);
      g.fillStyle = gr;
      g.fillRect(-R, -R, R * 2, R * 2);
      g.restore();
    }
    for (let i = 0; i < n; i++) {
      const x = rand(0, W), d = rand(0, 1) ** 1.4, y = yAt(x) + d * deep, l = size * (0.5 + d) * rand(0.6, 1.3);
      if (Math.random() < 0.05) {
        g.fillStyle = ['#fff6da', '#ffd27a', '#f7b2c4', '#d9c8ff'][i % 4];
        g.fillRect(x, y - l, size * 0.32, size * 0.32);
        continue;
      }
      g.strokeStyle = hexA(tones[i % tones.length], 0.55);
      g.lineWidth = Math.max(0.7, size * 0.14);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + rand(-0.4, 0.5) * l, y - l);
      g.stroke();
    }
  };

  const build = () => {
    k = Math.max(0.6, Math.min(1.3, Math.min(w, h) / 800));
    // sky
    sky = layer(w, h, () => {}, 1);
    const s = sky.getContext('2d')!;
    const grd = s.createLinearGradient(0, 0, 0, horizon());
    for (const [k, c] of [[0, '#17355c'], [0.4, '#4f86b0'], [0.68, '#b9c3b4'], [0.86, '#f6cf94'], [1, '#ffe2a0']] as [number, string][]) grd.addColorStop(k, c);
    s.fillStyle = grd;
    s.fillRect(0, 0, w, h);
    const sx = w * 0.3, sy = horizon() - h * 0.06;
    const sun = s.createRadialGradient(sx, sy, 0, sx, sy, Math.max(w, h) * 0.5);
    sun.addColorStop(0, 'rgba(255,240,200,0.95)');
    sun.addColorStop(0.06, 'rgba(255,225,160,0.7)');
    sun.addColorStop(0.3, 'rgba(255,200,120,0.18)');
    sun.addColorStop(1, 'rgba(255,200,120,0)');
    s.fillStyle = sun;
    s.fillRect(0, 0, w, h);

    // the sun's rays, soft-edged: one small picture, drawn turning slowly
    const D = Math.hypot(w, h) * 1.5;
    rays = layer(D, D, (g) => {
      g.translate(D / 2, D / 2);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + rand(-0.1, 0.1), wide = rand(0.03, 0.1);
        for (let q = 4; q > 0; q--) {
          g.fillStyle = `rgba(255,226,160,${0.035})`;
          g.beginPath();
          g.moveTo(0, 0);
          g.arc(0, 0, D / 2, a - (wide * q) / 4, a + (wide * q) / 4);
          g.fill();
        }
      }
      g.globalCompositeOperation = 'destination-in';
      const f = g.createRadialGradient(0, 0, 0, 0, 0, D / 2);
      f.addColorStop(0, '#000');
      f.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = f;
      g.fillRect(-D / 2, -D / 2, D, D);
    }, 0.3);

    layers = [];
    spots = [];
    // far: snowy mountains and a tall waterfall
    {
      const [c, g] = canvas();
      const W = w + PAD * 2;
      const peaks = Math.max(4, Math.round(w / 260));
      for (const [row, tall, c] of [[0, 0.3, { lit: '#a9b4c4', dark: '#5f7896', snow: '#fff4e2', haze: '#f3cfa0' }], [1, 0.19, { lit: '#8fa6a6', dark: '#47697a', snow: '#f6efe2', haze: '#dcc79c' }]] as const) {
        const list = Array.from({ length: peaks + 2 }, (_, i) => ({ x: ((i + (row ? 0.05 : 0.5) + rand(-0.25, 0.25)) / peaks) * W, H: h * tall * rand(0.6, 1.15) }));
        for (const p of list.sort((a, b) => b.H - a.H)) mountain(g, p.x, horizon() + 14, (W / peaks) * rand(0.75, 1.15), p.H, c);
      }
      const down = g.createLinearGradient(0, horizon() - h * 0.05, 0, horizon() + h * 0.08);
      down.addColorStop(0, '#9dbb92');
      down.addColorStop(1, '#5f927a');
      g.fillStyle = down;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, horizon() + h * 0.02 - Math.abs(Math.sin(x * 0.0035 + 0.6)) * h * 0.07);
      g.lineTo(W, h);
      g.closePath();
      g.fill();
      // woods on the far downs
      for (let i = 0; i < W * 1.1; i++) {
        const x = rand(0, W), y = horizon() + h * 0.02 - Math.abs(Math.sin(x * 0.0035 + 0.6)) * h * 0.07 + rand(3, h * 0.05);
        if (Math.sin(x * 0.013) + Math.sin(x * 0.031 + y * 0.12) < rand(0, 0.7)) continue;
        g.fillStyle = hexA(['#4a7a64', '#5b8c70', '#7fa97c'][i % 3], 0.8);
        g.beginPath();
        g.ellipse(x, y, rand(1.5, 3.6), rand(2, 4), 0, 0, Math.PI * 2);
        g.fill();
      }
      layers.push({ c, depth: 0.25 });
    }
    // mid: rolling hills with a few pillars
    {
      const [c, g] = canvas();
      const y0 = horizon() + h * 0.06, amp = h * 0.03, f = 0.004, ph = 1;
      hill(g, y0, amp, f, ph, '#b3cf74', '#4f7f45');
      meadow(g, (x) => hillY(x, y0, amp, f, ph), w * 2.4, 6 * k, ['#d6e08a', '#7fae5c', '#5c9150'], h * 0.2);
      for (let i = 0; i < Math.max(2, Math.round(w / 420)); i++) {
        const x = rand(PAD, w + PAD), base = hillY(x, y0, amp, f, ph) + 6;
        const sp = { x, base, hgt: rand(40, 75) * k, wid: rand(10, 14) * k, lean: rand(-0.3, 0.3), layer: 0 };
        spots.push(sp);
        pillar(g, x, base, sp.hgt, sp.wid, sp.lean, '#7fae5c', rand(0, 10));
      }
      layers.push({ c, depth: 0.55 });
    }
    // near: the front meadow with big leaning pillars and rubble
    {
      const [c, g] = canvas();
      const y0 = horizon() + h * 0.22, amp = h * 0.04, f = 0.003, ph = 3;
      hill(g, y0, amp, f, ph, '#8cba58', '#1f4a30');
      meadow(g, (x) => hillY(x, y0, amp, f, ph), w * 4, 13 * k, ['#a9cc62', '#5f9a48', '#3b7840', '#7fb552'], h * 0.24);
      const at = w > h ? [0.08, 0.9, 0.62] : [0.12, 0.86];
      at.forEach((fx, i) => {
        const x = PAD + w * fx, base = hillY(x, y0, amp, f, ph) + 14;
        const sp = { x, base, hgt: rand(110, 170) * k, wid: rand(22, 30) * k, lean: (i % 2 ? 1 : -1) * rand(0.12, 0.35), layer: 1 };
        spots.push(sp);
        pillar(g, x, base, sp.hgt, sp.wid, sp.lean, '#5a8f44', i * 3.1);
      });
      for (let i = 0; i < Math.round(w / 140); i++) {
        const x = rand(PAD, w + PAD);
        rubble(g, x, hillY(x, y0, amp, f, ph) + rand(10, 40), rand(6, 14) * k, rand(-0.5, 0.5));
      }
      layers.push({ c, depth: 1 });
    }
  };

  /** A flock bursts out from behind a random pillar: birds leave one by one, each at its own angle and speed. */
  const flock = (n: number) => {
    if (!spots.length) return;
    const sp = spots[Math.floor(Math.random() * spots.length)];
    const scale = sp.layer ? 1 : 0.65;
    for (let i = 0; i < n; i++) {
      const f = rand(0.3, 0.85); // how far up the shaft it starts
      const dir = Math.random() < 0.5 ? -1 : 1;
      birds.push({
        x: sp.x + Math.sin(sp.lean) * sp.hgt * f + rand(-sp.wid, sp.wid) * 0.3, y: sp.base - Math.cos(sp.lean) * sp.hgt * f,
        vx: dir * rand(0.8, 2.4) * scale, vy: -rand(0.6, 2.2) * scale, flap: rand(0, 6), wait: Math.round(rand(0, 50)) + i * Math.round(rand(3, 10)),
        layer: sp.layer, s: scale,
      });
    }
  };

  /** Birds of one layer (0: behind the mid hills' pillars, 1: behind the front pillars); x is in layer space. */
  let ctxRef: CanvasRenderingContext2D | null = null;
  const drawBirds = (layer: number, px: number) => {
    const ctx = ctxRef!;
    const depth = layer ? 1 : 0.55;
    ctx.strokeStyle = '#2a3040';
    for (let i = birds.length - 1; i >= 0; i--) {
      const b = birds[i];
      if (b.layer !== layer) continue;
      if (b.wait > 0) {
        b.wait--;
        continue;
      }
      b.flap += 0.3;
      b.vy = b.vy * 0.985 - 0.01; // keep climbing, levelling out
      b.x += b.vx;
      b.y += b.vy;
      const sx = b.x - PAD - px * depth;
      if (sx < -80 || sx > w + 80 || b.y < -40) {
        birds.splice(i, 1);
        continue;
      }
      // a little body with a forked tail, broad wings beating, the sun catching the upper one
      const f = Math.sin(b.flap), s = b.s * 1.15, d = Math.sign(b.vx) || 1;
      ctx.save();
      ctx.translate(sx, b.y);
      ctx.scale(d * s, s);
      ctx.rotate(Math.atan2(b.vy, Math.abs(b.vx)) * 0.6);
      ctx.fillStyle = '#2f3a4c';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 1.9, 0, 0, Math.PI * 2);
      ctx.moveTo(-3, 0), ctx.lineTo(-9, -2), ctx.lineTo(-7.4, 0.2), ctx.lineTo(-9, 2), ctx.closePath();
      ctx.moveTo(4, -1.4), ctx.lineTo(7.6, -0.2), ctx.lineTo(4, 1);
      ctx.fill();
      for (const [k, c] of [[0.75, '#4a586c'], [1, '#fff0c8']] as const) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(3, -0.6);
        ctx.quadraticCurveTo(3, -f * 6 * k, -2 * k, -f * 11 * k);
        ctx.quadraticCurveTo(-4, -f * 5 * k, -3.4, 0.4);
        ctx.fill();
      }
      ctx.restore();
    }
  };

  return {
    dev: { Flock: () => (nextFlock = 0) },
    touch: true,
    resize(nw, nh) {
      w = nw;
      h = nh;
      build();
      clouds = Array.from({ length: 5 }, (_, i) => {
        const W = rand(200, 420) * Math.max(0.7, k), far = i % 2;
        return { x: (w * (i + rand(0, 0.8))) / 5, y: h * (far ? rand(0.3, 0.42) : rand(0.08, 0.24)), img: cumulus(W * (far ? 0.6 : 1), W * (far ? 0.26 : 0.48), ['#fffaf0', '#f3dcc8', '#a9a9c0'], -0.35, 0.2), v: rand(0.05, 0.15) };
      });
      grass = Array.from({ length: Math.round(w / 4) }, () => ({ x: rand(0, w), hgt: rand(18, 58) * k, seed: rand(0, 10), bend: 0, c: BLADES[Math.floor(rand(0, 4))] }));
      motes = Array.from({ length: 45 }, () => ({ x: rand(0, w), y: rand(0, h), vx: 0, vy: 0, s: rand(1, 2.6), life: 1 }));
      birds = [];
    },
    click(x, y) {
      rings.push({ x, y, r: 0 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + rand(-0.2, 0.2), s = rand(2, 5);
        leaves.push(bit({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, decay: rand(0.007, 0.012), r: rand(4, 7), c: ['#a9cc62', '#5f9a48', '#e6d27a'][i % 3], rot: a, vr: rand(-0.12, 0.12), kind: rand(0, 9) }));
      }
      for (let i = 0; i < 18; i++) {
        const a = rand(0, Math.PI * 2), sp = rand(1, 4);
        motes.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: rand(1.5, 3), life: 1 });
      }
      const n = Math.round(rand(4, 8));
      flock(n);
      badgeCount('birdwatcher', 100, n); // birds you've sent up, across visits
    },
    frame({ ctx, t, mouse: m }) {
      ctxRef = ctx;
      put(ctx, sky);
      const px = (m.active ? m.nx : Math.sin(t * 0.05) * 0.2) * PAD * 2;
      // sun rays, slowly turning
      ctx.save();
      ctx.translate(w * 0.3, horizon() - h * 0.06);
      ctx.beginPath(); // nothing of them shows below the hills, so don't paint it
      ctx.rect(-w, -h, w * 2, h * 1.1);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      if (rays) {
        ctx.rotate(t * 0.012);
        ctx.globalAlpha = 0.75 + Math.sin(t * 0.4) * 0.2;
        put(ctx, rays, -rays.lw / 2, -rays.lh / 2);
      }
      ctx.restore();
      // clouds
      for (const c of clouds) {
        c.x += c.v;
        if (c.x > w) c.x = -c.img.lw;
        put(ctx, c.img, c.x, c.y - c.img.lh / 2);
      }
      // far layer, then a waterfall pouring off the tallest cliff and two floating islands
      const [far, mid, near] = layers;
      if (far) put(ctx, far.c, -PAD - px * far.depth, 0, h * 0.18);
      ([[0.16, 0.2, 1, 0], [0.84, 0.13, 0.7, 2]] as const).forEach(([fx, fy, sz, ph], i) => {
        const ix = w * fx - px * 0.4, iy = h * fy + Math.sin(t * 0.5 + ph) * 6, s = sz * k;
        if (!isles[i] || isles[i].s !== s) isles[i] = paintIsle(s, 3 + i * 11);
        const isle = isles[i];
        // the waterfall: a ribbon off the edge, streaks running down it, breaking into mist below
        const fx0 = ix + isle.fall.x, fy0 = iy + isle.fall.y, len = 120 * s;
        const fallG = ctx.createLinearGradient(0, fy0, 0, fy0 + len);
        fallG.addColorStop(0, 'rgba(225,242,255,.85)');
        fallG.addColorStop(0.7, 'rgba(225,242,255,.4)');
        fallG.addColorStop(1, 'rgba(225,242,255,0)');
        ctx.fillStyle = fallG;
        ctx.beginPath();
        ctx.moveTo(fx0 - 3 * s, fy0);
        ctx.lineTo(fx0 + 3 * s, fy0);
        ctx.lineTo(fx0 + 7 * s, fy0 + len);
        ctx.lineTo(fx0 - 6 * s, fy0 + len);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        for (let j = 0; j < 4; j++) {
          const yy = ((t * 70 * s + j * 30 * s) % (len * 0.8));
          ctx.fillRect(fx0 - 2 * s + (j % 3) * 1.5 * s, fy0 + yy, Math.max(1, s), 8 * s);
        }
        for (let j = 0; j < 5; j++) {
          const a = (t * 0.6 + j / 5) % 1;
          ctx.fillStyle = `rgba(235,245,255,${0.18 * (1 - a)})`;
          ctx.beginPath();
          ctx.arc(fx0 + Math.sin(j * 2.1 + t) * 8 * s, fy0 + len * 0.75 + a * 20 * s, (5 + a * 12) * s, 0, Math.PI * 2);
          ctx.fill();
        }
        put(ctx, isle.c, ix - isle.ox, iy - isle.oy);
        // little rocks drifting under it, each on its own bob
        ctx.fillStyle = '#6e5c4a';
        for (let j = 0; j < 3; j++) {
          const rx = ix + (j - 1) * 26 * s + 6 * s, ry = iy + (95 + j * 14) * s + Math.sin(t * 0.8 + j * 2 + ph) * 4 * s, r = (6 - j * 1.5) * s;
          ctx.beginPath();
          ctx.moveTo(rx - r, ry);
          ctx.lineTo(rx + r, ry - r * 0.2);
          ctx.lineTo(rx + r * 0.2, ry + r * 1.2);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#86b860';
          ctx.fillRect(rx - r, ry - r * 0.35, r * 1.9, r * 0.35);
          ctx.fillStyle = '#6e5c4a';
        }
      });
      drawBirds(0, px);
      if (mid) put(ctx, mid.c, -PAD - px * mid.depth, 0, h * 0.44);

      nextFlock -= 1 / 60;
      if (nextFlock <= 0) {
        flock(Math.round(rand(3, 7)));
        nextFlock = rand(9, 18);
      }
      drawBirds(1, px);
      if (near) put(ctx, near.c, -PAD - px * near.depth, 0, h * 0.5);

      // long grass along the bottom: sways, and parts around the cursor
      ctx.lineCap = 'round';
      ctx.lineWidth = 2;
      for (const c of BLADES) {
        ctx.strokeStyle = c;
        ctx.beginPath(); // one path per shade
        for (const g of grass) {
          if (g.c !== c) continue;
          const base = h + 2;
          let push = 0;
          if (m.active && m.y > base - g.hgt - 40) {
            const dx = g.x - m.x;
            if (Math.abs(dx) < 60) push = Math.sign(dx || 1) * (1 - Math.abs(dx) / 60) * 18;
          }
          g.bend += (push - g.bend) * 0.12;
          const sway = Math.sin(t * 1.2 + g.seed + g.x * 0.01) * 5 + g.bend;
          ctx.moveTo(g.x, base);
          ctx.quadraticCurveTo(g.x + sway * 0.3, base - g.hgt * 0.6, g.x + sway, base - g.hgt);
        }
        ctx.stroke();
      }

      // golden motes
      for (let i = motes.length - 1; i >= 0; i--) {
        const p = motes[i];
        if (m.active) {
          const d = Math.hypot(m.x - p.x, m.y - p.y);
          if (d < 150 && d > 1) {
            p.vx += ((m.x - p.x) / d) * 0.015;
            p.vy += ((m.y - p.y) / d) * 0.015;
          }
        }
        p.vx = p.vx * 0.97 + Math.sin(t * 0.6 + p.s * 4) * 0.01;
        p.vy = p.vy * 0.97 - 0.004;
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10 || p.x < -20 || p.x > w + 20) {
          if (motes.length > 45) {
            motes.splice(i, 1);
            continue;
          }
          Object.assign(p, { x: rand(0, w), y: h + 5, vx: 0, vy: 0 });
        }
        drawGlow(ctx, p.x, p.y, p.s * 0.8, gold, 0.45 + Math.sin(t * 2 + p.s * 5) * 0.3);
      }
      ctx.globalAlpha = 1;

      // a tap: rings of gold and green light, a flash like the sun in a blade, leaves whirling up out of it
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.r += 5;
        const a = Math.max(0, 1 - r.r / 180), k = 1 - a, R = 180 * (1 - a ** 2.4);
        drawRing(ctx, r.x, r.y, R, gold, a * 0.75);
        drawRing(ctx, r.x, r.y, R * 0.68, green, a * 0.6);
        drawGlow(ctx, r.x, r.y, 6 + k * 14, gold, a * a * 0.8);
        drawGlow(ctx, r.x, r.y, 5 * a, '#ffffff', a);
        for (let q = 0; q < 8; q++) {
          const an = (q / 8) * Math.PI * 2 + 0.2 + k * 0.3, L = (q % 2 ? 40 : 78) * a;
          drawStreak(ctx, r.x + Math.cos(an) * (R * 0.4 + L), r.y + Math.sin(an) * (R * 0.4 + L), Math.cos(an), Math.sin(an), L, 1.3, '#fff6cf', a * 0.9);
        }
        if (r.r > 180) rings.splice(i, 1);
      }
      leaves = stepBits(leaves, 0.03, 0.965);
      for (const l of leaves) {
        l.vx += Math.sin(t * 3 + l.kind) * 0.05;
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(l.rot);
        ctx.scale(1, 0.35 + Math.abs(Math.sin(t * 4 + l.kind)) * 0.65);
        ctx.globalAlpha = Math.min(1, l.life * 3);
        ctx.fillStyle = l.c;
        ctx.beginPath();
        ctx.moveTo(-l.r, 0);
        ctx.quadraticCurveTo(0, -l.r * 0.75, l.r, 0);
        ctx.quadraticCurveTo(0, l.r * 0.75, -l.r, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
}
