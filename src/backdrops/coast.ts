/**
 * Neon Coast: a sunset beach city (the signature orange → hot pink → purple sunset, with teal).
 * - a big low sun melting into the ocean, its reflection broken up by the waves
 * - a neon skyline along the shore, palm silhouettes swaying in the foreground, gulls overhead
 * - a convertible drives the coast road now and then; a speedboat crosses leaving a white wake
 * - click: six "wanted" stars pop up in an arc and fade
 */
import { rand, type Effect } from './kit';

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export default function coast(colors: string[]): Effect {
  const [pink, orange, teal] = colors;
  let w = 0, h = 0;
  let sky: HTMLCanvasElement | null = null;
  let palms: { x: number; hgt: number; lean: number; seed: number }[] = [];
  let skyline: { x: number; w: number; h: number; neon: string; seed: number }[] = [];
  let car: { x: number; dir: number } | null = null;
  let nextCar = rand(4, 9);
  let boat: { x: number; dir: number } | null = null;
  let nextBoat = rand(10, 20);
  let gulls: { x: number; y: number; vx: number; flap: number }[] = [];
  let stars: { x: number; y: number; life: number; delay: number }[] = [];
  const horizon = () => h * 0.6;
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
    // ocean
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

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildSky();
      const p = h > w;
      palms = [
        { x: w * 0.04, hgt: h * 0.5, lean: 0.15 }, { x: w * 0.14, hgt: h * 0.36, lean: -0.05 },
        { x: w * 0.95, hgt: h * 0.46, lean: -0.16 }, { x: w * 0.86, hgt: h * 0.3, lean: 0.05 },
        ...(p ? [] : [{ x: w * 0.24, hgt: h * 0.22, lean: 0.08 }, { x: w * 0.77, hgt: h * 0.24, lean: -0.06 }]),
      ].map((q) => ({ ...q, seed: rand(0, 10) }));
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
      // the six stars, in a small arc above the spot
      for (let i = 0; i < 6; i++) stars.push({ x: x + (i - 2.5) * 28, y: y - 30 + Math.abs(i - 2.5) * 5, life: 1.4, delay: i * 0.08 });
    },
    frame({ ctx, t }) {
      if (sky) ctx.drawImage(sky, 0, 0);
      const hy = horizon();
      // the sun, half set, with a glow
      const sr = Math.min(w, h) * 0.16, sx = w * (h > w ? 0.5 : 0.6), sy = hy + sr * 0.15; // clear of the headline
      const glow = ctx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 3);
      glow.addColorStop(0, 'rgba(255,190,120,0.45)');
      glow.addColorStop(1, 'rgba(255,120,150,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, hy);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, hy);
      ctx.clip();
      const sg = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
      sg.addColorStop(0, '#fff1b0');
      sg.addColorStop(1, orange);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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
        boat = { x: dir > 0 ? -60 : w + 60, dir };
        nextBoat = rand(18, 32);
      }
      if (boat) {
        boat.x += boat.dir * 2.2;
        const by = hy + (h - hy) * 0.28;
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(boat.x - boat.dir * 12, by + 2);
        ctx.lineTo(boat.x - boat.dir * 140, by - 4);
        ctx.moveTo(boat.x - boat.dir * 12, by + 2);
        ctx.lineTo(boat.x - boat.dir * 140, by + 9);
        ctx.stroke();
        ctx.fillStyle = '#f4f0ff';
        ctx.beginPath();
        ctx.moveTo(boat.x - boat.dir * 14, by - 4);
        ctx.lineTo(boat.x + boat.dir * 16, by - 2);
        ctx.lineTo(boat.x - boat.dir * 12, by + 3);
        ctx.closePath();
        ctx.fill();
        if (boat.x < -200 || boat.x > w + 200) boat = null;
      }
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
        car = { x: dir > 0 ? -80 : w + 80, dir };
        nextCar = rand(8, 16);
      }
      if (car) {
        car.x += car.dir * 3;
        const cy = ry + (h - ry) * 0.5;
        ctx.save();
        ctx.translate(car.x, cy);
        ctx.scale(car.dir, 1);
        // a low convertible: body, windshield, headlight beam, taillight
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
        ctx.fillStyle = teal;
        ctx.beginPath();
        ctx.moveTo(-32, -2);
        ctx.lineTo(-30, -12);
        ctx.lineTo(18, -13);
        ctx.lineTo(32, -7);
        ctx.lineTo(32, -1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(220,245,255,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(4, -13);
        ctx.lineTo(10, -21);
        ctx.stroke();
        ctx.fillStyle = '#0b0614';
        for (const wx of [-20, 20]) {
          ctx.beginPath();
          ctx.arc(wx, 0, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ff3b6b';
        ctx.fillRect(-33, -10, 3, 4);
        ctx.restore();
        if (car.x < -200 || car.x > w + 200) car = null;
      }
      // palms in front of everything
      for (const p of palms) drawPalm(ctx, p.x, h, p.hgt, p.lean, t, p.seed);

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
