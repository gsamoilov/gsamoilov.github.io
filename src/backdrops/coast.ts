/**
 * Neon Coast: a sunset beach city (the signature orange → hot pink → purple sunset, with teal).
 * - a big low sun melting into the ocean, its reflection broken up by the waves
 * - a neon skyline along the shore, palm silhouettes swaying in the foreground, gulls overhead
 * - a convertible drives the coast road now and then; a speedboat crosses leaving a white wake
 * - click: six "wanted" stars pop up in an arc and fade. Click the car and it gets six stars of its own and
 *   floors it with police cars after it; click the boat and police boats and a helicopter give chase
 */
import { badgeEvent, drawGlow, rand, type Effect } from './kit';

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export default function coast(colors: string[]): Effect {
  const [pink, orange, teal] = colors;
  let w = 0, h = 0;
  let sky: HTMLCanvasElement | null = null;
  let palms: { x: number; hgt: number; lean: number; seed: number; img: HTMLCanvasElement; ox: number; oy: number }[] = [];
  let skyline: { x: number; w: number; h: number; neon: string; seed: number }[] = [];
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
    sky = document.createElement('canvas');
    sky.width = w;
    sky.height = h;
    const g = sky.getContext('2d')!;
    const sg = g.createLinearGradient(0, 0, 0, horizon());
    sg.addColorStop(0, '#2a0f4a');
    sg.addColorStop(0.35, '#7a1f6e');
    sg.addColorStop(0.65, pink);
    sg.addColorStop(0.9, orange);
    sg.addColorStop(1, '#ffd08a');
    g.fillStyle = sg;
    g.fillRect(0, 0, w, horizon());
    // soft clouds lit from below
    for (let i = 0; i < 6; i++) {
      const cy = horizon() * rand(0.25, 0.7), cx = rand(0, w), cw = rand(120, 300);
      const cg = g.createLinearGradient(0, cy - 10, 0, cy + 10);
      cg.addColorStop(0, 'rgba(255,170,190,0)');
      cg.addColorStop(1, 'rgba(255,200,170,0.4)');
      g.fillStyle = cg;
      g.beginPath();
      g.ellipse(cx, cy, cw, 9, 0, 0, Math.PI * 2);
      g.fill();
    }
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
    og.addColorStop(0, '#3b1d6e');
    og.addColorStop(0.5, '#1f2a6b');
    og.addColorStop(1, '#0f1a44');
    g.fillStyle = og;
    g.fillRect(0, horizon(), w, h - horizon());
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
    const leaf = Math.max(1.2, ph * 0.009);
    ctx.lineWidth = leaf;
    ctx.beginPath();
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + seed + Math.sin(t * 1.2 + seed + i) * 0.05;
      const side = Math.cos(a), depth = Math.sin(a); // depth: towards/away from us, so foreshortened
      const reach = ph * (0.36 + hash(seed + i) * 0.1) * (0.35 + 0.65 * Math.abs(side));
      const lift = ph * (0.06 + hash(seed * 2 + i) * 0.08);
      const droop = reach * (0.55 + hash(seed * 3 + i) * 0.35) * (0.6 + 0.4 * Math.abs(side));
      const p1x = tx + side * reach * 0.55, p1y = ty - lift + depth * ph * 0.02;
      const p2x = tx + side * reach, p2y = ty + droop * 0.5 + depth * ph * 0.04;
      const steps = 16;
      let px = tx, py = ty;
      for (let j = 1; j <= steps; j++) {
        const u = j / steps, q = 1 - u;
        const sx = q * q * tx + 2 * q * u * p1x + u * u * p2x, sy = q * q * ty + 2 * q * u * p1y + u * u * p2y;
        // the midrib
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        // leaflets: longest a third of the way out, angled towards the tip and hanging down
        const len = reach * 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7;
        const dx = sx - px, dy = sy - py, dl = Math.hypot(dx, dy) || 1;
        const ux = dx / dl, uy = dy / dl;
        for (const sgn of [1, -1]) {
          const nx = -uy * sgn, ny = ux * sgn;
          let lx = ux * 0.55 + nx, ly = uy * 0.55 + ny + 0.9; // gravity pulls them down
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
        return { ...q, seed, img, ox, oy };
      });
      skyline = [];
      let x = w * (h > w ? 0.62 : 0.72);
      while (x < w * 0.99) {
        const bw = rand(14, 34), bh = rand(h * 0.05, h * 0.2);
        skyline.push({ x, w: bw, h: bh, neon: Math.random() < 0.5 ? pink : teal, seed: rand(0, 10) });
        x += bw + rand(1, 5);
      }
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
      if (sky) ctx.drawImage(sky, 0, 0);
      const hy = horizon();
      const sr = Math.min(w, h) * 0.16, sx = w * (h > w ? 0.5 : 0.6); // the sun (baked into the sky)
      // the skyline on the right shore: dark towers with neon edges and windows
      for (const b of skyline) {
        ctx.fillStyle = '#1d0b33';
        ctx.fillRect(b.x, hy - b.h, b.w, b.h);
        ctx.globalAlpha = 0.65 + Math.sin(t * 2 + b.seed) * 0.2;
        ctx.fillStyle = b.neon;
        ctx.fillRect(b.x, hy - b.h, b.w, 2);
        ctx.globalAlpha = 0.5;
        for (let wy = hy - b.h + 6; wy < hy - 4; wy += 7) if (Math.sin(wy * 3.7 + b.seed) > 0.2) ctx.fillRect(b.x + 3, wy, b.w - 6, 2);
        ctx.globalAlpha = 1;
      }
      // sun reflection on the water: broken horizontal strokes, shimmering
      for (let y = hy + 4; y < h; y += 6) {
        const k = (y - hy) / (h - hy);
        const half = sr * (1 - k * 0.6) * (0.6 + Math.sin(t * 2 + y * 0.3) * 0.25);
        ctx.globalAlpha = 0.5 * (1 - k);
        ctx.fillStyle = k < 0.3 ? '#ffd9a0' : pink;
        ctx.fillRect(sx - half + Math.sin(t + y) * 6, y, half * 2, 2);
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
      ctx.fillStyle = '#3a1a3f';
      ctx.fillRect(0, ry - 12, w, 12);
      ctx.fillStyle = '#16081f';
      ctx.fillRect(0, ry, w, h - ry);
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
