/**
 * Neon Coast: a sunset beach city (the signature orange → hot pink → purple sunset, with teal).
 * - a big low sun melting into the ocean, its reflection broken up by the waves
 * - a neon skyline along the shore, palm silhouettes swaying in the foreground, gulls overhead
 * - a convertible drives the coast road now and then; a speedboat crosses leaving a white wake
 * - click: six "wanted" stars pop up in an arc and fade. Click the car and it gets six stars of its own and
 *   floors it with police cars after it; click the boat and police boats and a helicopter give chase
 */
import { badgeEvent, drawGlow, rand, type Effect, cumulus, drawHaze, haze, hexA, layer, put, type Layer } from './kit';

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export default function coast(colors: string[]): Effect {
  const [pink, orange, teal] = colors;
  let w = 0, h = 0;
  let sky: Layer | null = null, city: Layer | null = null;
  let glints: { u: number; y: number; l: number; ph: number }[] = []; // the sun's broken path on the water
  let palms: { x: number; hgt: number; lean: number; seed: number; img: HTMLCanvasElement; ox: number; oy: number }[] = [];
  let beacons: { x: number; y: number }[] = [];
  let car: { x: number; dir: number; wanted: number } | null = null;
  let nextCar = rand(4, 9);
  let boat: { x: number; dir: number; wanted: number } | null = null;
  // the police: cruisers on the road, boats on the water, a helicopter over them (lane: offset from the road's
  // middle, or from the boat's line on the water)
  let cops: { kind: 'car' | 'boat' | 'heli'; x: number; lane: number; dir: number; v: number }[] = [];
  let nextBoat = rand(10, 20);
  let gulls: { x: number; y: number; vx: number; flap: number }[] = [];
  let stars: { x: number; y: number; life: number; delay: number }[] = [];
  const horizon = () => h * 0.6;
  const flare = { x: 0, y: 0, a: 0 };
  // [distance along sun→cursor (1 = at the cursor), radius × sun, colour, strength, shape]
  const GHOSTS: [number, number, string, number, 'hex' | 'ring' | 'dot'][] = [
    [0.22, 0.1, '255,214,150', 0.5, 'dot'],
    [0.45, 0.34, '255,120,190', 0.16, 'hex'],
    [0.62, 0.12, '110,235,225', 0.35, 'dot'],
    [0.85, 0.55, '255,170,110', 0.1, 'ring'],
    [1.12, 0.26, '120,200,255', 0.2, 'hex'],
    [1.45, 0.07, '255,240,210', 0.55, 'dot'],
    [1.7, 0.75, '255,90,170', 0.07, 'ring'],
  ];
  const hexPath = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.closePath();
  };
  const drawFlare = (g: CanvasRenderingContext2D, lx: number, ly: number, cx: number, cy: number, a: number, sr: number) => {
    g.save();
    g.globalCompositeOperation = 'lighter';
    // the anamorphic streak through the sun: a thin teal-pink line, wider as the camera nears it
    const sw = sr * (2.5 + a * 3);
    const st = g.createLinearGradient(lx - sw, 0, lx + sw, 0);
    st.addColorStop(0, 'rgba(110,235,225,0)');
    st.addColorStop(0.5, `rgba(255,225,240,${0.5 * a})`);
    st.addColorStop(1, 'rgba(255,90,170,0)');
    g.fillStyle = st;
    g.fillRect(lx - sw, ly - 1.5, sw * 2, 3);
    const core = g.createRadialGradient(lx, ly, 0, lx, ly, sr * 0.9);
    core.addColorStop(0, `rgba(255,236,200,${0.35 * a})`);
    core.addColorStop(1, 'rgba(255,236,200,0)');
    g.fillStyle = core;
    g.fillRect(lx - sr, ly - sr, sr * 2, sr * 2);
    for (const [f, rk, col, k, shape] of GHOSTS) {
      const x = lx + (cx - lx) * f, y = ly + (cy - ly) * f, r = sr * rk;
      const al = k * a;
      if (shape === 'ring') {
        g.strokeStyle = `rgba(${col},${al})`;
        g.lineWidth = Math.max(1.5, r * 0.06);
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.stroke();
        continue;
      }
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(${col},${shape === 'dot' ? al : al * 0.4})`);
      rg.addColorStop(shape === 'dot' ? 0.35 : 0.8, `rgba(${col},${al * 0.6})`);
      rg.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = rg;
      if (shape === 'hex') {
        hexPath(g, x, y, r);
        g.fill();
        g.strokeStyle = `rgba(${col},${al * 0.8})`;
        g.lineWidth = 1;
        g.stroke();
      } else g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.restore();
  };
  const roadY = () => h - Math.max(36, h * 0.07);

  const buildSky = () => {
    sky = layer(w, h, () => {});
    const g = sky.getContext('2d')!;
    const sg = g.createLinearGradient(0, 0, 0, horizon());
    sg.addColorStop(0, '#1f0d42');
    sg.addColorStop(0.34, '#6b1d72');
    sg.addColorStop(0.65, pink);
    sg.addColorStop(0.9, orange);
    sg.addColorStop(1, '#ffd08a');
    g.fillStyle = sg;
    g.fillRect(0, 0, w, horizon());
    // stars coming out in the violet, high streaks of cloud, and towers of cumulus along the horizon
    for (let i = 0; i < w / 9; i++) {
      g.fillStyle = `rgba(255,225,250,${rand(0.2, 0.7)})`;
      g.fillRect(rand(0, w), rand(0, 1) ** 1.6 * horizon() * 0.45, 1.2, 1.2);
    }
    for (const [y, H, c, a] of [[0.1, 0.4, '#3d1660', 0.6], [0.24, 0.34, '#ff6fae', 0.55], [0.45, 0.3, '#ffb08a', 0.6]] as [number, number, string, number][]) drawHaze(g, haze(256, 40, 3, c, 0.4, 0.72), rand(0, w), y * horizon(), w * 2, H * horizon(), a);
    for (const [fx, cw] of [[0.02, 0.3], [0.2, 0.2], [0.42, 0.16], [0.8, 0.26], [1, 0.34]]) {
      const W = Math.max(220, w * cw), c = cumulus(W, W * 0.42, ['#ffb59a', '#c8508f', '#6c2a80'], 0.55 - fx, 0.6);
      g.globalAlpha = 0.92;
      put(g, c, w * fx - W / 2, horizon() - W * 0.36);
    }
    g.globalAlpha = 1;
    // the sun, half set, with a glow
    const sr = Math.min(w, h) * 0.16, sx = w * (h > w ? 0.5 : 0.6), sy = horizon() + sr * 0.15; // clear of the headline
    const glow = g.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 3);
    glow.addColorStop(0, 'rgba(255,190,120,0.45)');
    glow.addColorStop(1, 'rgba(255,120,150,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, horizon());
    const sunG = g.createLinearGradient(0, sy - sr, 0, sy + sr);
    sunG.addColorStop(0, '#fff1b0');
    sunG.addColorStop(1, orange);
    g.fillStyle = sunG;
    g.beginPath();
    g.arc(sx, sy, sr, 0, Math.PI * 2);
    g.fill();
    // ocean (over the sun's lower half)
    const og = g.createLinearGradient(0, horizon(), 0, h);
    for (const [k, c] of [[0, '#d8567f'], [0.06, '#8d3a86'], [0.3, '#45307f'], [0.65, '#1f2766'], [1, '#101848']] as [number, string][]) og.addColorStop(k, c);
    g.fillStyle = og;
    g.fillRect(0, horizon(), w, h - horizon());
    // the swell: thousands of little faces, some catching the pink sky, some the deep water; larger towards us
    const D = h - horizon();
    for (let i = 0; i < w * 3; i++) {
      const v = (i / (w * 3)) ** 1.6, y = horizon() + 2 + v * D, l = (3 + v * 46) * rand(0.5, 1.3), x = rand(-20, w), near = Math.exp(-(((x - sx) / (w * 0.22)) ** 2));
      g.fillStyle = Math.random() < 0.45 + near * 0.3 ? `rgba(255,${Math.round(110 + near * 90)},${Math.round(170 - near * 40)},${(0.1 + near * 0.22) * (1.1 - v * 0.6)})` : `rgba(16,12,60,${0.1 + v * 0.14})`;
      g.beginPath();
      g.ellipse(x, y, l, 0.6 + v * 1.7, 0, 0, Math.PI * 2);
      g.fill();
    }
  };

  /** The beach and the coast road (painted onto the still picture). */
  const paintShore = () => {
    const g = sky!.getContext('2d')!, ry = roadY();
    const sand = g.createLinearGradient(0, ry - 30, 0, ry);
    sand.addColorStop(0, 'rgba(150,70,120,0)');
    sand.addColorStop(0.35, '#7c3c6c');
    sand.addColorStop(1, '#4a2148');
    g.fillStyle = sand;
    g.fillRect(0, ry - 30, w, 30);
    for (let i = 0; i < w; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,190,190,.16)' : 'rgba(20,4,30,.2)';
      g.fillRect(rand(0, w), rand(ry - 18, ry - 2), rand(1, 4), 1);
    }
    const road = g.createLinearGradient(0, ry, 0, h);
    road.addColorStop(0, '#2b1236');
    road.addColorStop(1, '#130719');
    g.fillStyle = road;
    g.fillRect(0, ry, w, h - ry);
    g.fillStyle = '#6a3a66'; // the kerb, catching the light
    g.fillRect(0, ry - 2, w, 2.5);
    const sheen = g.createRadialGradient(w * 0.6, ry, 0, w * 0.6, ry, w * 0.35);
    sheen.addColorStop(0, 'rgba(255,130,140,.28)');
    sheen.addColorStop(1, 'rgba(255,130,140,0)');
    g.fillStyle = sheen;
    g.fillRect(0, ry, w, h - ry);
  };

  /** The city on the right shore: a hazy far row, then towers of all shapes with lit windows and neon, on the water below. */
  const paintCity = () => {
    const D = h - horizon(), up = h * 0.34;
    beacons = [];
    const towers = layer(w, up, (g) => {
      for (const near of [0, 1]) {
        let x = w * (h > w ? 0.56 : near ? 0.7 : 0.64);
        while (x < w + 10) {
          const bw = rand(14, 36), mid = Math.exp(-(((x - w * 0.86) / (w * 0.09)) ** 2)), bh = h * (0.04 + (0.05 + mid * 0.16) * rand(0.5, 1.15)) * (near ? 1 : 1.12), top = up - bh, kind = rand(0, 1), neon = Math.random() < 0.5 ? pink : teal;
          const gr = g.createLinearGradient(x, 0, x + bw, 0);
          gr.addColorStop(0, near ? '#5a1f5c' : '#a03a78');
          gr.addColorStop(0.22, near ? '#2a0f42' : '#87306f');
          gr.addColorStop(1, near ? '#170829' : '#6f2867');
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(x, up);
          if (kind < 0.3) [[0, 0.1], [0.18, 0.1], [0.18, 0.04], [0.36, 0.04], [0.36, 0], [0.64, 0], [0.64, 0.04], [0.82, 0.04], [0.82, 0.1], [1, 0.1]].forEach(([u, v]) => g.lineTo(x + bw * u, top + bh * v)); // stepped
          else if (kind < 0.5) g.lineTo(x, top + bw * 0.6), g.lineTo(x + bw, top); // slanted roof
          else if (kind < 0.65) g.lineTo(x, top + bw * 0.5), g.quadraticCurveTo(x + bw / 2, top - bw * 0.4, x + bw, top + bw * 0.5); // rounded
          else g.lineTo(x, top), g.lineTo(x + bw, top);
          g.lineTo(x + bw, up);
          g.fill();
          if (!near) {
            x += bw + rand(-4, 10);
            continue;
          }
          for (let wy = top + bw * 0.7; wy < up - 4; wy += 4.5) for (let wx = x + 3; wx < x + bw - 3; wx += 4) {
            if (Math.random() > 0.42) continue;
            g.fillStyle = hexA(Math.random() < 0.7 ? '#ffd9a0' : neon, rand(0.35, 0.95));
            g.fillRect(wx, wy, 1.9, 2.2);
          }
          if (Math.random() < 0.55) { // a neon edge up one side and over the roofline
            g.fillStyle = neon;
            g.fillRect(x, top + bw * 0.65, 1.4, bh * 0.75);
            g.fillStyle = hexA(neon, 0.18);
            g.fillRect(x - 2, top + bw * 0.65, 6, bh * 0.75);
          }
          if (bh > h * 0.14) {
            g.fillStyle = '#170829';
            g.fillRect(x + bw / 2 - 0.7, top - h * 0.025, 1.4, h * 0.03);
            beacons.push({ x: x + bw / 2, y: horizon() - bh - h * 0.025 });
          }
          x += bw + rand(0, 6);
        }
      }
    });
    city = layer(w, up + D, (g) => {
      // upside down in the water, sliced and smeared by the swell
      for (let y = 0; y < up * 0.75; y += 2) {
        const k = y / (up * 0.75);
        g.save();
        g.beginPath();
        g.rect(0, up + y, w, 1.5);
        g.clip();
        g.globalAlpha = 0.6 * (1 - k);
        g.translate(Math.sin(y * 0.7) * (1 + k * 5), up * 2);
        g.scale(1, -1);
        put(g, towers, 0, 0);
        g.restore();
      }
      put(g, towers, 0, 0);
    });
  };

  const drawPalm = (ctx: CanvasRenderingContext2D, x: number, base: number, ph: number, lean: number, t: number, seed: number) => {
    const sway = Math.sin(t * 0.9 + seed) * ph * 0.015;
    const tx = x + lean * ph + sway, ty = base - ph;
    ctx.strokeStyle = '#1a0624';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(3, ph * 0.035);
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + lean * ph * 0.2 + ph * 0.04, base - ph * 0.55, tx, ty);
    ctx.stroke();
    // rings on the trunk
    ctx.lineWidth = Math.max(1, ph * 0.006);
    ctx.strokeStyle = '#2a0c36';
    for (let k = 0.15; k < 0.95; k += 0.07) {
      const q = 1 - k, bx = q * q * x + 2 * q * k * (x + lean * ph * 0.2 + ph * 0.04) + k * k * tx;
      const by = q * q * base + 2 * q * k * (base - ph * 0.55) + k * k * ty;
      const r = Math.max(1.5, ph * 0.02);
      ctx.beginPath();
      ctx.moveTo(bx - r, by + r * 0.3);
      ctx.lineTo(bx + r, by - r * 0.3);
      ctx.stroke();
    }
    ctx.strokeStyle = '#1a0624';
    ctx.fillStyle = '#1a0624';
    // fronds: an arching midrib with leaflets hanging off both sides, longest mid-way, drooping with gravity
    const leaf = Math.max(1, ph * 0.0062);
    ctx.lineWidth = leaf;
    ctx.beginPath();
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + seed + Math.sin(t * 1.2 + seed + i) * 0.05;
      const side = Math.cos(a), depth = Math.sin(a); // depth: towards/away from us, so foreshortened
      const reach = ph * (0.36 + hash(seed + i) * 0.1) * (0.35 + 0.65 * Math.abs(side));
      const lift = ph * (0.1 + hash(seed * 2 + i) * 0.2);
      const droop = reach * (0.1 + hash(seed * 3 + i) * 0.95) * (0.6 + 0.4 * Math.abs(side));
      const p1x = tx + side * reach * 0.55, p1y = ty - lift + depth * ph * 0.02;
      const p2x = tx + side * reach, p2y = ty + droop * 0.5 + depth * ph * 0.04;
      const steps = 34;
      let px = tx, py = ty;
      for (let j = 1; j <= steps; j++) {
        const u = j / steps, q = 1 - u;
        const sx = q * q * tx + 2 * q * u * p1x + u * u * p2x, sy = q * q * ty + 2 * q * u * p1y + u * u * p2y;
        // the midrib
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        // leaflets: longest a third of the way out, angled towards the tip and hanging down
        const len = reach * 0.22 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7;
        const dx = sx - px, dy = sy - py, dl = Math.hypot(dx, dy) || 1;
        const ux = dx / dl, uy = dy / dl;
        for (const sgn of [1, -1]) {
          const nx = -uy * sgn, ny = ux * sgn;
          let lx = ux * 0.95 + nx, ly = uy * 0.95 + ny + 0.45; // gravity pulls them down
          const ll = Math.hypot(lx, ly);
          lx /= ll;
          ly /= ll;
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(sx + lx * len * 0.5 + ux * len * 0.15, sy + ly * len * 0.35, sx + lx * len, sy + ly * len);
        }
        px = sx;
        py = sy;
      }
    }
    ctx.stroke();
    // a thicker base for each midrib near the crown, and coconuts
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = seed + i * 2.1;
      ctx.moveTo(tx + Math.cos(a) * ph * 0.018 + ph * 0.012, ty + ph * 0.02);
      ctx.arc(tx + Math.cos(a) * ph * 0.018, ty + ph * 0.02, ph * 0.012, 0, Math.PI * 2);
    }
    ctx.fill();
  };

  const drawStar = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  };

  /** A low convertible (or a police cruiser, with a light bar) at x on line y, facing dir. */
  const drawCar = (ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, cop: boolean, t: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    const beam = ctx.createLinearGradient(30, 0, 120, 0);
    beam.addColorStop(0, 'rgba(255,245,210,0.5)');
    beam.addColorStop(1, 'rgba(255,245,210,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(30, -6);
    ctx.lineTo(120, -14);
    ctx.lineTo(120, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = cop ? '#101634' : teal;
    ctx.beginPath();
    ctx.moveTo(-32, -2);
    ctx.lineTo(-30, -12);
    ctx.lineTo(18, -13);
    ctx.lineTo(32, -7);
    ctx.lineTo(32, -1);
    ctx.closePath();
    ctx.fill();
    if (cop) {
      ctx.fillStyle = '#e8ecf8';
      ctx.fillRect(-12, -11, 22, 8); // the door panel
      ctx.fillStyle = '#0b0614';
      ctx.fillRect(-14, -19, 26, 6); // the cabin roof
      const on = Math.floor(t * 8) % 2;
      ctx.fillStyle = on ? '#ff2a4a' : '#5a1020';
      ctx.fillRect(-8, -22, 7, 3);
      ctx.fillStyle = on ? '#2a3a7a' : '#3a8cff';
      ctx.fillRect(-1, -22, 7, 3);
    } else {
      ctx.strokeStyle = 'rgba(220,245,255,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, -13);
      ctx.lineTo(10, -21);
      ctx.stroke();
    }
    ctx.fillStyle = '#0b0614';
    for (const wx of [-20, 20]) {
      ctx.beginPath();
      ctx.arc(wx, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ff3b6b';
    ctx.fillRect(-33, -10, 3, 4);
    ctx.restore();
    if (cop) drawGlow(ctx, x - dir * 4 + (Math.floor(t * 8) % 2 ? -4 : 4) * dir, y - 20, 5, Math.floor(t * 8) % 2 ? '#ff2a4a' : '#3a8cff', 0.6);
    ctx.globalAlpha = 1;
  };

  /** A speedboat with its wake and bow spray (a police boat: navy hull, white stripe, a light bar on the cabin). */
  const drawBoat = (ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, cop: boolean, t: number) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - dir * 40, y + 3);
    ctx.lineTo(x - dir * 190, y - 5);
    ctx.moveTo(x - dir * 40, y + 3);
    ctx.lineTo(x - dir * 190, y + 12);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * 1.5, 1.5);
    // churned water at the stern, spray off the bow
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 5; i++) ctx.fillRect(-30 - i * 5 - ((t * 60 + i * 7) % 5), 1 + Math.sin(t * 9 + i) * 1.5, 4, 1.5);
    for (let i = 0; i < 4; i++) {
      const k = (t * 3 + i * 0.25) % 1;
      ctx.globalAlpha = 1 - k;
      ctx.fillRect(18 - k * 10, -2 - Math.sin(k * Math.PI) * 6 - i, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
    // the hull: a flat stern, the bow raised to a point
    ctx.fillStyle = cop ? '#101634' : '#f4f0ff';
    ctx.beginPath();
    ctx.moveTo(-26, -3);
    ctx.lineTo(12, -4);
    ctx.lineTo(28, -9);
    ctx.quadraticCurveTo(24, 1, 12, 3);
    ctx.lineTo(-24, 3);
    ctx.closePath();
    ctx.fill();
    // a stripe down the side
    ctx.strokeStyle = cop ? '#e8ecf8' : pink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-25, 0);
    ctx.lineTo(20, -2.5);
    ctx.stroke();
    // the cabin: a raked windshield and a low roof
    ctx.fillStyle = cop ? '#e8ecf8' : '#2a1846';
    ctx.beginPath();
    ctx.moveTo(4, -4);
    ctx.lineTo(-3, -11);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-12, -4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(160,220,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(2.5, -5);
    ctx.lineTo(-3.5, -10);
    ctx.lineTo(-5, -10);
    ctx.lineTo(-5, -5);
    ctx.closePath();
    ctx.fill();
    // the outboard
    ctx.fillStyle = '#0b0614';
    ctx.fillRect(-30, -7, 5, 9);
    ctx.restore();
    if (cop) {
      const on = Math.floor(t * 8) % 2;
      ctx.fillStyle = on ? '#ff2a4a' : '#3a8cff';
      ctx.fillRect(x - dir * 12 - 4, y - 20, 8, 3);
      drawGlow(ctx, x - dir * 12, y - 19, 4, on ? '#ff2a4a' : '#3a8cff', 0.7);
      ctx.globalAlpha = 1;
    }
  };

  /** The police helicopter, its searchlight on (tx, ty) when there's something to light. */
  const drawHeli = (ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, t: number, tx: number | null, ty: number) => {
    if (tx !== null) {
      const lg = ctx.createLinearGradient(x, y, tx, ty);
      lg.addColorStop(0, 'rgba(255,250,220,0.35)');
      lg.addColorStop(1, 'rgba(255,250,220,0.08)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(x + dir * 6, y + 5);
      ctx.lineTo(tx - 34, ty + 4);
      ctx.lineTo(tx + 34, ty + 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.fillStyle = '#120820';
    ctx.strokeStyle = '#120820';
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12, -1);
    ctx.lineTo(-40, -4); // tail boom
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, 12);
    ctx.lineTo(14, 12); // skids
    ctx.moveTo(-6, 7);
    ctx.lineTo(-6, 12);
    ctx.moveTo(8, 7);
    ctx.lineTo(8, 12);
    ctx.moveTo(0, -8);
    ctx.lineTo(0, -12);
    ctx.stroke();
    ctx.fillStyle = 'rgba(160,200,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(8, -1, 7, 4, 0, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    // the rotors: a blur, shimmering
    const span = 38 * (0.75 + Math.abs(Math.sin(t * 31)) * 0.25);
    ctx.strokeStyle = 'rgba(18,8,32,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-span, -12);
    ctx.lineTo(span, -12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-40, -4, 6 * Math.abs(Math.sin(t * 27)) + 1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (Math.floor(t * 2) % 2) drawGlow(ctx, x - dir * 40, y - 4, 2.5, '#ff2a4a', 0.8);
    ctx.globalAlpha = 1;
  };

  /** The click's six stars at half size, popping in one by one over a wanted vehicle (since: when it got them). */
  const drawWanted = (ctx: CanvasRenderingContext2D, x: number, y: number, since: number) => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1a0624';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const pop = Math.min(1, Math.max(0, (since - i * 0.08) * 6));
      if (!pop) continue;
      drawStar(ctx, x + (i - 2.5) * 14, y + Math.abs(i - 2.5) * 2.5, 5.5 * pop);
      ctx.stroke();
      ctx.fill();
    }
  };

  return {
    dev: { Boat: () => (nextBoat = 0), Car: () => (nextCar = 0) },
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildSky();
      paintShore();
      const p = h > w;
      palms = [
        { x: w * 0.04, hgt: h * 0.5, lean: 0.15 }, { x: w * 0.14, hgt: h * 0.36, lean: -0.05 },
        { x: w * 0.95, hgt: h * 0.46, lean: -0.16 }, { x: w * 0.86, hgt: h * 0.3, lean: 0.05 },
        ...(p ? [] : [{ x: w * 0.24, hgt: h * 0.22, lean: 0.08 }, { x: w * 0.77, hgt: h * 0.24, lean: -0.06 }]),
      ].map((q) => {
        // each palm drawn once (its fronds are a couple of thousand curves), then just swayed from its foot
        const seed = rand(0, 10), k = Math.min(devicePixelRatio || 1, 1.5);
        const W = q.hgt * (1.5 + Math.abs(q.lean)), H = q.hgt * 1.3;
        const ox = W / 2 + (q.lean * q.hgt) / 2, oy = H - 2;
        const img = document.createElement('canvas');
        img.width = Math.ceil(W * k);
        img.height = Math.ceil(H * k);
        const g = img.getContext('2d')!;
        g.scale(k, k);
        drawPalm(g, ox, oy, q.hgt, q.lean, 0, seed);
        // the sunset catching the side that faces it
        const right = q.x < w * 0.6, rim = g.createLinearGradient(right ? W : 0, 0, W / 2, 0);
        rim.addColorStop(0, 'rgba(255,110,130,.6)');
        rim.addColorStop(1, 'rgba(255,110,130,0)');
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = rim;
        g.fillRect(0, 0, W, H);
        return { ...q, seed, img, ox, oy };
      });
      paintCity();
      glints = Array.from({ length: 150 }, () => { const v = rand(0, 1) ** 1.3; return { u: rand(-1, 1), y: horizon() + 3 + v * (roadY() - 40 - horizon()), l: (5 + v * 34) * rand(0.5, 1.2), ph: rand(0, 6.3) }; });
      gulls = Array.from({ length: 3 }, () => ({ x: rand(0, w), y: rand(h * 0.12, h * 0.35), vx: rand(0.4, 0.8), flap: rand(0, 6) }));
    },
    click(x, y) {
      const ry = roadY(), by = horizon() + (h - horizon()) * 0.28;
      if (car && !car.wanted && Math.abs(x - car.x) < 45 && Math.abs(y - (ry + (h - ry) / 2)) < 26) {
        car.wanted = performance.now();
        const from = car.dir > 0 ? -90 : w + 90;
        cops.push({ kind: 'car', x: from, lane: 0, dir: car.dir, v: 6.4 }, { kind: 'car', x: from - car.dir * 120, lane: (h - ry) * 0.24, dir: car.dir, v: 6.8 }, { kind: 'car', x: from - car.dir * 260, lane: 0, dir: car.dir, v: 6.2 });
        if (boat?.wanted) badgeEvent('most-wanted'); // land and sea at once
        return;
      }
      if (boat && !boat.wanted && Math.abs(x - boat.x) < 45 && Math.abs(y - by) < 26) {
        boat.wanted = performance.now();
        const from = boat.dir > 0 ? -80 : w + 80;
        cops.push({ kind: 'boat', x: from, lane: -6, dir: boat.dir, v: 4.6 }, { kind: 'boat', x: from - boat.dir * 110, lane: 10, dir: boat.dir, v: 4.9 }, { kind: 'heli', x: from - boat.dir * 60, lane: -h * 0.2, dir: boat.dir, v: 4.4 });
        if (car?.wanted) badgeEvent('most-wanted');
        return;
      }
      // the six stars, in a small arc above the spot
      for (let i = 0; i < 6; i++) stars.push({ x: x + (i - 2.5) * 28, y: y - 30 + Math.abs(i - 2.5) * 5, life: 1.4, delay: i * 0.08 });
    },
    frame({ ctx, t, mouse: m }) {
      put(ctx, sky);
      const hy = horizon();
      const sr = Math.min(w, h) * 0.16, sx = w * (h > w ? 0.5 : 0.6); // the sun (baked into the sky)
      put(ctx, city, 0, hy - h * 0.34);
      for (const b of beacons) drawGlow(ctx, b.x, b.y, 1.8, '#ff4a5a', Math.max(0.1, Math.sin(t * 2 + b.x)));
      // the sun's path on the water: glints that come and go, spreading as it nears us
      for (const g of glints) {
        const k = (g.y - hy) / (h - hy), a = Math.sin(t * 2.2 + g.ph);
        if (a < -0.2) continue;
        ctx.globalAlpha = (0.25 + a * 0.75) * (1 - k * 0.65);
        ctx.fillStyle = k < 0.22 ? '#ffe9b8' : k < 0.5 ? '#ffb98a' : '#ff7fae';
        ctx.beginPath();
        ctx.ellipse(sx + g.u * sr * (0.55 + k * 0.7) + Math.sin(t * 0.8 + g.ph) * 4, g.y, g.l * (0.6 + a * 0.4), 0.9 + k * 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // speedboat with a wake
      nextBoat -= 1 / 60;
      if (!boat && nextBoat <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        boat = { x: dir > 0 ? -60 : w + 60, dir, wanted: 0 };
        nextBoat = rand(18, 32);
      }
      const by = hy + (h - hy) * 0.28;
      for (const c of cops) if (c.kind === 'boat' && c.lane < 0) (c.x += c.dir * c.v), drawBoat(ctx, c.x, by + c.lane, c.dir, true, t);
      if (boat) {
        boat.x += boat.dir * (boat.wanted ? 4.2 : 2.2);
        drawBoat(ctx, boat.x, by, boat.dir, false, t);
        if (boat.wanted) drawWanted(ctx, boat.x, by - 32, (performance.now() - boat.wanted) / 1000);
        if (boat.x < -200 || boat.x > w + 200) boat = null;
      }
      for (const c of cops) if (c.kind === 'boat' && c.lane >= 0) (c.x += c.dir * c.v), drawBoat(ctx, c.x, by + c.lane, c.dir, true, t);
      // gulls
      ctx.strokeStyle = '#2a0f3a';
      ctx.lineWidth = 1.6;
      for (const gl of gulls) {
        gl.x += gl.vx;
        gl.flap += 0.12;
        if (gl.x > w + 30) Object.assign(gl, { x: -30, y: rand(h * 0.12, h * 0.35) });
        const f = Math.sin(gl.flap) * 4;
        ctx.beginPath();
        ctx.moveTo(gl.x - 8, gl.y - f);
        ctx.quadraticCurveTo(gl.x - 3, gl.y - 3, gl.x, gl.y);
        ctx.quadraticCurveTo(gl.x + 3, gl.y - 3, gl.x + 8, gl.y - f);
        ctx.stroke();
      }
      // beach + the coast road
      const ry = roadY();
      // foam sliding up the wet sand and back
      ctx.lineWidth = 2;
      for (const [i, c] of ['rgba(255,190,215,.35)', 'rgba(255,225,235,.7)'].entries()) {
        ctx.strokeStyle = c;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 14) ctx.lineTo(x, ry - 27 + i * 5 + Math.sin(x * 0.02 + i * 2) * 2.5 + Math.sin(x * 0.007 - t * 0.4) * 3 + Math.sin(t * 0.7 + i * 0.7) * 3);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,220,150,0.4)';
      ctx.setLineDash([16, 14]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, ry + (h - ry) / 2);
      ctx.lineTo(w, ry + (h - ry) / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      nextCar -= 1 / 60;
      if (!car && nextCar <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        car = { x: dir > 0 ? -80 : w + 80, dir, wanted: 0 };
        nextCar = rand(8, 16);
      }
      const cy = ry + (h - ry) * 0.5;
      for (const c of cops) if (c.kind === 'car' && c.lane < 0.5) (c.x += c.dir * c.v), drawCar(ctx, c.x, cy + c.lane, c.dir, true, t);
      if (car) {
        car.x += car.dir * (car.wanted ? 5.6 : 3);
        drawCar(ctx, car.x, cy, car.dir, false, t);
        if (car.wanted) drawWanted(ctx, car.x, cy - 36, (performance.now() - car.wanted) / 1000);
        if (car.x < -200 || car.x > w + 200) car = null;
      }
      for (const c of cops) if (c.kind === 'car' && c.lane >= 0.5) (c.x += c.dir * c.v), drawCar(ctx, c.x, cy + c.lane, c.dir, true, t);
      // the helicopter hangs over the boat while there's one to chase, then carries on
      for (const c of cops) {
        if (c.kind !== 'heli') continue;
        if (boat?.wanted) c.x += (boat.x - c.dir * 30 - c.x) * 0.03 + c.dir * 1.5;
        else c.x += c.dir * c.v;
        drawHeli(ctx, c.x, by + c.lane + Math.sin(t * 1.7) * 4, c.dir, t, boat?.wanted ? boat.x : null, by);
      }
      cops = cops.filter((c) => c.x > -400 && c.x < w + 400);
      // palms in front of everything
      for (const p of palms) {
        ctx.save();
        ctx.translate(p.x, h);
        ctx.rotate(Math.sin(t * 0.9 + p.seed) * 0.012);
        ctx.drawImage(p.img, -p.ox, -p.oy, p.img.width / Math.min(devicePixelRatio || 1, 1.5), p.img.height / Math.min(devicePixelRatio || 1, 1.5));
        ctx.restore();
      }

      // a lens flare: the cursor is where the camera points. Ghosts line up from the sun through it, stronger the
      // nearer the cursor is to the sun; it eases in and out instead of snapping
      {
        const lx = sx, ly = hy - sr * 0.35; // the bright top of the half-set sun
        if (flare.a < 0.01 && m.active) [flare.x, flare.y] = [m.x, m.y]; // appear where the cursor is, not glide in
        flare.x += ((m.active ? m.x : flare.x) - flare.x) * 0.12;
        flare.y += ((m.active ? m.y : flare.y) - flare.y) * 0.12;
        const near = Math.max(0, 1 - Math.hypot(flare.x - lx, flare.y - ly) / (Math.max(w, h) * 0.75));
        flare.a += ((m.active ? near : 0) - flare.a) * 0.06;
        if (flare.a > 0.01) drawFlare(ctx, lx, ly, flare.x, flare.y, flare.a, sr);
      }

      // wanted stars
      for (let i = stars.length - 1; i >= 0; i--) {
        const s = stars[i];
        if (s.delay > 0) {
          s.delay -= 1 / 60;
          continue;
        }
        s.life -= 0.012;
        const pop = Math.min(1, (1.4 - s.life) * 6);
        ctx.globalAlpha = Math.max(0, Math.min(1, s.life));
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#1a0624';
        ctx.lineWidth = 3;
        drawStar(ctx, s.x, s.y, 11 * pop);
        ctx.stroke();
        ctx.fill();
        if (s.life <= 0) stars.splice(i, 1);
      }
      ctx.globalAlpha = 1;
    },
  };
}
