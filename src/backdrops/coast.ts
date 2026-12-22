/**
 * Neon Coast: a sunset beach city (the signature orange → hot pink → purple sunset, with teal).
 * - a big low sun melting into the ocean, its reflection broken up by the waves
 * - a neon skyline along the shore, palm silhouettes swaying in the foreground, gulls overhead
 * - a convertible drives the coast road now and then; a speedboat crosses leaving a white wake
 * - click: six "wanted" stars pop up in an arc and fade. Click the car and it gets six stars of its own and
 *   floors it with police cars after it; click the boat and police boats and a helicopter give chase
 */
import { badgeEvent, drawGlow, drawRing, drawStreak, rand, type Effect, cumulus, drawHaze, haze, hexA, layer, put, type Layer } from './kit';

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
  // A real lens has many panes of glass: each bounces the sun back as a ghost in the shape of the iris, its colours
  // pulled slightly apart. [distance along sun→cursor (1 = at the cursor), radius × sun, colour, strength, edge-lit?]
  const GHOSTS: [number, number, [number, number, number], number, boolean][] = [
    [-0.35, 0.42, [120, 90, 255], 0.2, false],
    [0.28, 0.1, [255, 225, 170], 0.75, false],
    [0.42, 0.3, [255, 130, 90], 0.3, false],
    [0.55, 0.17, [120, 255, 215], 0.42, true],
    [0.78, 0.62, [255, 110, 170], 0.2, true],
    [1.05, 0.13, [255, 200, 120], 0.6, false],
    [1.2, 0.4, [90, 190, 255], 0.3, true],
    [1.5, 0.95, [150, 110, 255], 0.2, true],
    [1.62, 0.09, [255, 250, 235], 0.8, false],
    [1.95, 0.55, [255, 120, 80], 0.2, false],
  ];
  // everything in it is painted once, then only laid over the scene
  let lens: { ghosts: Layer[]; burst: Layer; streak: Layer; dust: Layer } | null = null;
  const paintLens = () => {
    const iris = (g: CanvasRenderingContext2D, r: number) => {
      g.beginPath();
      for (let i = 0; i < 8; i++) { // eight blades, their sides bowed a little
        const a = (i / 8) * Math.PI * 2 + 0.2, b = a + Math.PI / 8, e = a + Math.PI / 4;
        if (!i) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        g.quadraticCurveTo(Math.cos(b) * r * 1.01, Math.sin(b) * r * 1.01, Math.cos(e) * r, Math.sin(e) * r);
      }
      g.closePath();
    };
    const ghosts = GHOSTS.map(([, , col, , edge]) => layer(200, 200, (g) => {
      g.translate(100, 100);
      g.globalCompositeOperation = 'lighter';
      col.forEach((v, ch) => { // red, green and blue each focus at their own size: a rainbow fringe
        const r = 94 - ch * 5, c = [0, 0, 0];
        c[ch] = v;
        const rg = g.createRadialGradient(0, 0, 0, 0, 0, r);
        rg.addColorStop(0, `rgba(${c},${edge ? 0.12 : 0.75})`);
        rg.addColorStop(0.72, `rgba(${c},${edge ? 0.3 : 0.55})`);
        rg.addColorStop(0.95, `rgba(${c},${edge ? 1 : 0.4})`);
        rg.addColorStop(1, `rgba(${c},${edge ? 0.7 : 0.15})`);
        g.fillStyle = rg;
        iris(g, r);
        g.fill();
      });
    }, 1));
    const burst = layer(512, 512, (g) => {
      g.translate(256, 256);
      g.globalCompositeOperation = 'lighter';
      const n = 72;
      for (let i = 0; i < n; i++) {
        const main = i % 9 === 0, L = main ? rand(225, 256) : rand(60, 170), a = (i / n) * Math.PI * 2 + (main ? 0 : rand(-0.04, 0.04)), wd = main ? 5 : rand(1.5, 4);
        const rg = g.createLinearGradient(0, 0, L, 0);
        rg.addColorStop(0, `rgba(255,244,220,${main ? 0.75 : 0.3})`);
        rg.addColorStop(0.35, `rgba(255,205,150,${main ? 0.3 : 0.12})`);
        rg.addColorStop(1, 'rgba(255,120,150,0)');
        g.save();
        g.rotate(a);
        g.fillStyle = rg;
        g.beginPath(), g.moveTo(0, -wd), g.lineTo(L, 0), g.lineTo(0, wd), g.fill();
        g.restore();
      }
      const core = g.createRadialGradient(0, 0, 0, 0, 0, 150);
      core.addColorStop(0, 'rgba(255,250,235,.95)');
      core.addColorStop(0.18, 'rgba(255,232,190,.5)');
      core.addColorStop(0.5, 'rgba(255,170,130,.14)');
      core.addColorStop(1, 'rgba(255,120,140,0)');
      g.fillStyle = core;
      g.fillRect(-150, -150, 300, 300);
    }, 1);
    const streak = layer(512, 32, (g) => {
      for (const [H, a] of [[14, 0.28], [4, 0.6], [1.4, 1]]) {
        g.save();
        g.translate(256, 16);
        g.scale(256, H);
        const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        rg.addColorStop(0, `rgba(255,240,235,${a})`);
        rg.addColorStop(0.25, `rgba(255,150,200,${a * 0.6})`);
        rg.addColorStop(0.6, `rgba(120,150,255,${a * 0.3})`);
        rg.addColorStop(1, 'rgba(90,120,255,0)');
        g.fillStyle = rg;
        g.fillRect(-1, -1, 2, 2);
        g.restore();
      }
    }, 1);
    // specks and smears on the front of the glass, only seen where the sun rakes across them
    const dust = layer(512, 512, (g) => {
      for (let i = 0; i < 90; i++) {
        const a = rand(0, 7), d = rand(0.1, 1) ** 0.7 * 250, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, r = rand(1, 3) + rand(0, 1) ** 5 * 15, al = (1 - d / 256) * rand(0.15, 0.55);
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, `rgba(255,215,180,${al * 0.5})`);
        rg.addColorStop(0.8, `rgba(255,200,170,${al})`);
        rg.addColorStop(1, 'rgba(255,190,170,0)');
        g.fillStyle = rg;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }, 1);
    return { ghosts, burst, streak, dust };
  };
  const drawFlare = (g: CanvasRenderingContext2D, lx: number, ly: number, cx: number, cy: number, a: number, sr: number) => {
    lens ??= paintLens();
    const dx = cx - lx, dy = cy - ly, turn = Math.atan2(dy, dx);
    const at = (img: Layer, x: number, y: number, rw: number, rh: number, al: number, rot = 0) => {
      g.save();
      g.translate(x, y);
      if (rot) g.rotate(rot);
      g.globalAlpha = Math.min(1, al);
      g.drawImage(img, -rw, -rh, rw * 2, rh * 2);
      g.restore();
    };
    g.save();
    g.globalCompositeOperation = 'lighter';
    at(lens.dust, lx, ly, sr * 2.9, sr * 2.9, a * a * 0.9);
    // the starburst turns slightly as the camera moves
    const R = sr * (1.4 + a * 1.1);
    at(lens.burst, lx, ly, R, R, a, dx * 0.0007 - dy * 0.0005 + 0.1);
    // a thin rainbow round the sun, only on the side away from where the camera looks (stroked: a picture this big,
    // mostly empty, costs far more)
    const ux = -Math.cos(turn), uy = -Math.sin(turn), H = sr * 2.55;
    g.lineWidth = sr * 0.037;
    g.globalAlpha = a * a * 0.42;
    for (const [q, col] of [[-2, '110,80,255'], [-1, '70,170,255'], [0, '90,255,190'], [1, '255,225,110'], [2, '255,130,70'], [3, '255,60,90']] as const) {
      const lg = g.createLinearGradient(lx + ux * H, ly + uy * H, lx - ux * H * 0.3, ly - uy * H * 0.3);
      lg.addColorStop(0, `rgba(${col},${Math.abs(q - 0.5) > 2 ? 0.45 : 0.9})`);
      lg.addColorStop(1, `rgba(${col},0)`);
      g.strokeStyle = lg;
      g.beginPath();
      g.arc(lx, ly, H + q * sr * 0.036, turn + Math.PI - 1.9, turn + Math.PI + 1.9);
      g.stroke();
    }
    at(lens.streak, lx, ly, sr * (3.5 + a * 4.5), sr * 0.16, a * 0.9);
    // the ghosts: further out they stretch towards the edge of the frame and dim
    GHOSTS.forEach(([f, rk, , k], i) => {
      const r = sr * rk, far = Math.min(1, (Math.hypot(dx, dy) * Math.abs(f)) / (sr * 7));
      at(lens!.ghosts[i], lx + dx * f, ly + dy * f, r * (1 + far * 0.25), r * (1 - far * 0.1), k * a * (1 - far * 0.45), turn);
    });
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

  // the vehicles are painted once, large, facing right, and drawn small
  const art = new Map<string, Layer>();
  const pic = (id: string, W: number, H: number, paint: (g: CanvasRenderingContext2D) => void) => {
    let l = art.get(id);
    if (!l) art.set(id, (l = layer(W, H, paint, 4)));
    return l;
  };
  const wheel = (g: CanvasRenderingContext2D, x: number, y: number) => {
    g.fillStyle = '#0b0614';
    g.beginPath(), g.arc(x, y, 5.4, 0, Math.PI * 2), g.fill();
    g.fillStyle = '#d8d2ea';
    g.beginPath(), g.arc(x, y, 3.1, 0, Math.PI * 2), g.fill();
    g.fillStyle = '#4a3f66';
    for (let i = 0; i < 5; i++) g.beginPath(), g.arc(x + Math.cos(i * 1.257) * 2, y + Math.sin(i * 1.257) * 2, 0.65, 0, Math.PI * 2), g.fill();
  };
  const convertible = () => pic('car', 76, 32, (g) => {
    const b = g.createLinearGradient(0, 10, 0, 25);
    b.addColorStop(0, '#eafffb');
    b.addColorStop(0.18, teal);
    b.addColorStop(0.6, teal);
    b.addColorStop(1, '#123a52');
    // two people out for a drive, their hair in the wind
    g.fillStyle = '#5a2a22';
    g.beginPath(), g.arc(29, 9, 3, 0, Math.PI * 2), g.arc(38, 8.6, 3, 0, Math.PI * 2), g.fill();
    g.fillStyle = '#ffd36a';
    g.beginPath(), g.moveTo(31, 6), g.quadraticCurveTo(25, 4, 19, 8.6), g.quadraticCurveTo(25, 8.4, 28, 11), g.fill();
    g.fillStyle = '#1a0d22';
    g.beginPath(), g.moveTo(40.6, 7), g.quadraticCurveTo(38, 4.4, 34.6, 6.6), g.lineTo(35.4, 9.6), g.fill();
    g.fillStyle = pink;
    g.fillRect(26, 11.6, 6.4, 4), g.fillRect(35, 11.4, 6.4, 4);
    g.fillStyle = b;
    g.beginPath();
    g.moveTo(2, 22.5); g.quadraticCurveTo(0.5, 14.6, 5, 13.2); g.lineTo(22, 13.4); g.quadraticCurveTo(24, 15.4, 27, 15.4); g.lineTo(44, 15); g.quadraticCurveTo(62, 14, 72, 18); g.quadraticCurveTo(75, 20, 73.4, 24); g.lineTo(3, 24); g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(235,250,255,.9)'; // windshield
    g.lineWidth = 1.4;
    g.beginPath(), g.moveTo(45, 15), g.lineTo(51.4, 6.6), g.stroke();
    g.fillStyle = 'rgba(200,240,255,.28)';
    g.beginPath(), g.moveTo(45, 15), g.lineTo(51.4, 6.6), g.lineTo(52.4, 15), g.fill();
    g.fillStyle = '#ffffff'; // a pinstripe of chrome
    g.fillRect(4, 18.6, 67, 0.9);
    g.strokeStyle = 'rgba(8,24,44,.45)';
    g.lineWidth = 0.7;
    g.beginPath(), g.moveTo(26, 15.6), g.lineTo(26.6, 23), g.moveTo(45, 15), g.lineTo(44, 23), g.stroke();
    g.fillStyle = '#ff3b6b', g.fillRect(1.6, 15.6, 2.4, 3);
    g.fillStyle = '#fff8dc', g.fillRect(70.6, 18, 3, 2.6);
    wheel(g, 16.5, 24.4), wheel(g, 58, 24.4);
  });
  const cruiser = () => pic('cop', 76, 32, (g) => {
    const b = g.createLinearGradient(0, 8, 0, 25);
    b.addColorStop(0, '#7f8ed0');
    b.addColorStop(0.25, '#1d2656');
    b.addColorStop(1, '#070a1c');
    g.fillStyle = b;
    g.beginPath();
    g.moveTo(2, 23); g.lineTo(2.4, 14.4); g.lineTo(17, 13.2); g.quadraticCurveTo(22, 6.2, 28, 6); g.lineTo(42, 6); g.quadraticCurveTo(48, 6.6, 54, 13.4); g.lineTo(71, 15.4); g.quadraticCurveTo(74.6, 17, 73.6, 24); g.lineTo(3, 24); g.closePath();
    g.fill();
    g.fillStyle = '#eef1fb'; // the white doors
    g.beginPath(), g.moveTo(22, 14), g.lineTo(51, 14), g.lineTo(50, 23.4), g.lineTo(21, 23.4), g.fill();
    const win = g.createLinearGradient(20, 6, 52, 14);
    win.addColorStop(0, '#141a34');
    win.addColorStop(1, '#ff9ac0');
    g.fillStyle = win;
    g.beginPath(), g.moveTo(19.6, 13), g.quadraticCurveTo(24, 7.6, 28.4, 7.6), g.lineTo(34.4, 7.6), g.lineTo(34.4, 13), g.closePath();
    g.moveTo(36, 13), g.lineTo(36, 7.6), g.lineTo(41.6, 7.6), g.quadraticCurveTo(46, 8, 51, 13), g.closePath(), g.fill();
    g.fillStyle = '#c9a24a'; // the badge on the door
    drawStar(g, 42, 18.4, 3), g.fill();
    g.strokeStyle = 'rgba(8,10,28,.5)';
    g.lineWidth = 0.7;
    g.beginPath(), g.moveTo(35.2, 7.6), g.lineTo(35.2, 23.4), g.stroke();
    g.fillStyle = '#0b0e20', g.fillRect(28, 3.8, 14, 2.4);
    g.fillStyle = '#ff3b6b', g.fillRect(1.8, 15.4, 2.2, 3);
    g.fillStyle = '#fff8dc', g.fillRect(71, 17, 2.8, 2.6);
    wheel(g, 15.5, 24.4), wheel(g, 59, 24.4);
  });
  /** The two lamps of a light bar at (x, y), taking turns, and what they throw around them. */
  const strobe = (ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, t: number) => {
    const on = Math.floor(t * 8) % 2, col = on ? '#ff2a4a' : '#3a8cff';
    drawGlow(ctx, x, y + 8, 11, col, 0.3);
    drawGlow(ctx, x + (on ? -4 : 4) * dir, y, 3, col, 1);
    drawGlow(ctx, x + (on ? -4 : 4) * dir, y, 1.2, '#ffffff', 0.9);
    ctx.globalAlpha = 1;
  };

  /** A low convertible (or a police cruiser, with a light bar) at x on line y, facing dir. */
  const drawCar = (ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, cop: boolean, t: number) => {
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#08020e';
    ctx.beginPath(), ctx.ellipse(x, y + 5, 35, 3, 0, 0, Math.PI * 2), ctx.fill();
    drawStreak(ctx, x + dir * 158, y - 3, dir, 0.03, 126, 3.4, '#fff1cc', 0.5);
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 15 + x * 0.01) * 0.3);
    ctx.scale(dir, 1);
    ctx.drawImage(cop ? cruiser() : convertible(), -38, -25, 76, 32);
    ctx.restore();
    drawGlow(ctx, x + dir * 34, y - 6, 1.8, '#fff3d0', 0.9);
    drawGlow(ctx, x - dir * 35, y - 8, 1.6, '#ff3b6b', 0.8);
    ctx.globalAlpha = 1;
    if (cop) strobe(ctx, x - dir * 3, y - 21, dir, t);
  };

  const launch = (cop: boolean) => pic(cop ? 'copboat' : 'boat', 96, 40, (g) => {
    const b = g.createLinearGradient(0, 14, 0, 34);
    b.addColorStop(0, cop ? '#8c9ada' : '#ffffff');
    b.addColorStop(0.3, cop ? '#1d2656' : '#f7f0ff');
    b.addColorStop(1, cop ? '#070a1c' : '#a78fc4');
    g.fillStyle = '#0b0614'; // the outboards
    g.beginPath(), g.roundRect(3, 13, 8, 17, 2), g.fill();
    // the cabin: a raked screen, a hardtop on struts
    g.fillStyle = cop ? '#e8ecf8' : '#33204f';
    g.beginPath(), g.moveTo(30, 20), g.lineTo(31, 14), g.lineTo(53, 14), g.lineTo(60, 20), g.fill();
    const win = g.createLinearGradient(32, 8, 60, 18);
    win.addColorStop(0, '#26305c');
    win.addColorStop(1, '#ffc6d8');
    g.fillStyle = win;
    g.beginPath(), g.moveTo(45, 18), g.lineTo(45, 9.4), g.lineTo(50, 9.4), g.lineTo(59.6, 18), g.fill();
    g.fillStyle = cop ? '#f4f6ff' : pink;
    g.beginPath(), g.roundRect(28, 6.6, 25, 2.8, 1.2), g.fill();
    g.strokeStyle = '#d8d2ea';
    g.lineWidth = 1.2;
    g.beginPath(), g.moveTo(31, 9), g.lineTo(30, 18), g.stroke();
    g.fillStyle = b;
    g.beginPath();
    g.moveTo(8, 18.4); g.lineTo(60, 18); g.quadraticCurveTo(78, 16.6, 94, 9); g.quadraticCurveTo(88, 26, 68, 31.6); g.lineTo(11, 32); g.closePath();
    g.fill();
    g.fillStyle = cop ? '#eef1fb' : pink; // the stripe, sweeping up to the bow
    g.beginPath(), g.moveTo(8.6, 23), g.lineTo(60, 23), g.quadraticCurveTo(78, 21.6, 91, 13.4), g.quadraticCurveTo(80, 24.4, 62, 26), g.lineTo(9.4, 26), g.fill();
    if (!cop) g.fillStyle = teal, g.fillRect(9.6, 27.4, 50, 1.2);
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.fillRect(9, 18, 52, 0.9);
    g.strokeStyle = '#e4dcf2'; // bow rail
    g.lineWidth = 0.8;
    g.beginPath(), g.moveTo(62, 17.4), g.lineTo(64, 13), g.lineTo(87, 8), g.moveTo(72, 16), g.lineTo(73.4, 11), g.moveTo(80, 14), g.lineTo(81, 9.4), g.stroke();
  });
  /** A speedboat with its wake and bow spray (a police boat: navy hull, white stripe, a light bar on the cabin). */
  const drawBoat = (ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, cop: boolean, t: number) => {
    // the wake: a churned white road narrowing into the distance behind it, two bow waves spreading either side
    ctx.fillStyle = 'rgba(255,240,248,.5)';
    ctx.beginPath();
    ctx.moveTo(x - dir * 30, y + 2);
    for (let i = 0; i <= 12; i++) ctx.lineTo(x - dir * (30 + i * 17), y + 2 + i * 0.5 + Math.sin(t * 9 - i * 1.3) * 1.1);
    for (let i = 12; i >= 0; i--) ctx.lineTo(x - dir * (30 + i * 17), y + 7 - i * 0.05 + Math.cos(t * 8 - i * 1.7) * 1.1 - i * 0.1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.45)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x + dir * 22, y + 4), ctx.quadraticCurveTo(x - dir * 60, y + 3, x - dir * 210, y - 7);
    ctx.moveTo(x + dir * 22, y + 6), ctx.quadraticCurveTo(x - dir * 60, y + 10, x - dir * 210, y + 19);
    ctx.stroke();
    // skipping over the swell, bow up
    const hop = Math.abs(Math.sin(t * 3.1)) * 2;
    ctx.save();
    ctx.translate(x, y - hop);
    ctx.scale(dir, 1);
    ctx.rotate(-0.035 - hop * 0.012);
    ctx.drawImage(launch(cop), -48, -25, 96, 40);
    ctx.restore();
    // spray off the bow and the rooster tail at the stern
    for (let i = 0; i < 9; i++) {
      const q = (t * 2.1 + i / 9) % 1, bow = i % 2;
      drawGlow(ctx, x + dir * (bow ? 26 - q * 34 : -42 - q * 40), y + 4 - Math.sin(q * Math.PI) * (bow ? 9 : 15) - (i % 3), 1.1 + q * 1.3, '#fff4fa', (1 - q) * 0.75);
    }
    ctx.globalAlpha = 1;
    if (cop) strobe(ctx, x - dir * 8, y - 20 - hop, dir, t);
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
      ctx.fillStyle = '#2a0f3a';
      for (const gl of gulls) {
        gl.x += gl.vx;
        gl.flap += 0.12;
        if (gl.x > w + 30) Object.assign(gl, { x: -30, y: rand(h * 0.12, h * 0.35) });
        const f = Math.sin(gl.flap) * 4;
        // narrow bent wings on a small body
        ctx.beginPath();
        ctx.moveTo(gl.x - 11, gl.y - f * 0.6 + 1);
        ctx.quadraticCurveTo(gl.x - 7, gl.y - f - 4, gl.x - 1, gl.y - 0.8);
        ctx.quadraticCurveTo(gl.x + 6, gl.y - f - 4, gl.x + 11, gl.y - f * 0.6 + 1);
        ctx.quadraticCurveTo(gl.x + 6, gl.y - f - 1.4, gl.x + 2, gl.y + 1);
        ctx.lineTo(gl.x + 6, gl.y + 1.2);
        ctx.lineTo(gl.x + 1, gl.y + 2.4);
        ctx.lineTo(gl.x - 5, gl.y + 1.4);
        ctx.quadraticCurveTo(gl.x - 6, gl.y - f - 1.4, gl.x - 11, gl.y - f * 0.6 + 1);
        ctx.fill();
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
        const q = Math.min(1, (1.4 - s.life) * 5), pop = 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2; // past full size and back
        const a = Math.max(0, Math.min(1, s.life)), age = 1.4 - s.life;
        // each lands with a flash, and the row flickers red and blue like something's coming
        if (age < 0.25) drawRing(ctx, s.x, s.y, 8 + age * 130, '#ffffff', (1 - age / 0.25) * 0.8);
        drawGlow(ctx, s.x, s.y, 5, Math.floor(age * 9 + s.x * 0.02) % 2 ? '#ff2a4a' : '#3a8cff', a * 0.5);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#1a0624';
        ctx.lineWidth = 3;
        drawStar(ctx, s.x, s.y, Math.max(0, 12 * pop));
        ctx.stroke();
        ctx.fill();
        if (s.life <= 0) stars.splice(i, 1);
      }
      ctx.globalAlpha = 1;
    },
  };
}
