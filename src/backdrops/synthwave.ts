/**
 * Synthwave: an outrun sunset.
 * - striped neon sun on the horizon, mountains, palm trees, a perspective grid rolling towards you
 * - the vanishing point follows the cursor (parallax), the sun glows brighter when you're near it
 * - click: a neon ripple where you clicked (flattened onto the grid below the horizon, a ring in the sky)
 * - palm trees at different depths, a city skyline and tiny palms on the horizon
 * - a car's taillights now and then drive off towards the horizon; shooting stars overhead
 */
import { rand, type Effect } from './kit';

export default function synthwave(colors: string[]): Effect {
  let w = 0, h = 0;
  let stars: { x: number; y: number; r: number }[] = [];
  const ripples: { x: number; y: number; r: number }[] = [];
  let palms: { x: number; hgt: number; lean: number; seed: number }[] = [];
  let farPalms: { x: number; hgt: number }[] = [];
  let grove: { x: number; hgt: number; lean: number; seed: number }[] = [];
  let skyline: { x: number; bw: number; bh: number; lit: number[] }[] = [];
  let car: { z: number; lane: number } | null = null;
  let nextCar = 5;
  let shoot: { x: number; y: number; life: number } | null = null;
  const [pink, purple, cyan] = colors;

  const horizonY = () => h * 0.66;

  /** A palm silhouette: curved trunk and drooping fronds, scaled by height; sways gently. */
  const drawPalm = (ctx: CanvasRenderingContext2D, px: number, baseY: number, ph: number, lean: number, t: number, seed: number, glow = 0) => {
    if (glow > 0) {
      // neon rim: the same palm, a bit thicker, in pink underneath the silhouette
      const prev = ctx.strokeStyle, a = ctx.globalAlpha;
      ctx.strokeStyle = pink;
      ctx.globalAlpha = a * 0.45;
      drawPalm(ctx, px, baseY, ph, lean, t, seed, -glow);
      ctx.strokeStyle = prev;
      ctx.globalAlpha = a;
    }
    const k = ph / 400; // scale relative to a 400px palm
    const extra = glow < 0 ? -glow : 0;
    const sway = Math.sin(t * 0.8 + seed) * 6 * k;
    const topX = px + lean * ph + sway, topY = baseY - ph;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.5, 9 * k) + extra;
    ctx.beginPath();
    ctx.moveTo(px, baseY);
    ctx.quadraticCurveTo(px + lean * ph * 0.2 + 12 * k, baseY - ph * 0.5, topX, topY);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, 5 * k) + extra;
    for (let f = 0; f < 7; f++) {
      const a = (f / 7) * Math.PI * 2 + 0.3;
      const reach = (70 + (f % 2) * 18) * k;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(topX + Math.cos(a) * reach * 0.55, topY - 22 * k + Math.sin(a) * 8 * k, topX + Math.cos(a) * reach, topY + (22 + Math.abs(Math.sin(a)) * 26) * k);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      stars = Array.from({ length: 90 }, () => ({ x: rand(0, w), y: rand(0, h * 0.6), r: rand(0.4, 1.4) }));
      // big palms frame the edges (some leaning in), smaller ones further back
      const S = Math.min(1, h / 800);
      palms = [
        { x: 0.04, hgt: 0.52, lean: 0.12 }, { x: 0.14, hgt: 0.36, lean: -0.05 }, { x: 0.22, hgt: 0.24, lean: 0.06 },
        { x: 0.97, hgt: 0.48, lean: -0.14 }, { x: 0.89, hgt: 0.32, lean: 0.04 },
        ...(w > 700 ? [{ x: 0.31, hgt: 0.17, lean: -0.03 }, { x: 0.83, hgt: 0.2, lean: -0.06 }] : []),
      ].map((p) => ({ x: p.x * w, hgt: p.hgt * h * (0.8 + S * 0.2), lean: p.lean, seed: rand(0, 10) }));
      const vxBase = w > 900 ? w * 0.72 : w / 2;
      farPalms = Array.from({ length: Math.round(w / 90) }, () => ({ x: rand(0, w), hgt: rand(14, 30) })).filter((p) => Math.abs(p.x - vxBase) > w * 0.12);
      // a shadowy palm grove on low dunes, off to the left where the road doesn't go
      const groveEnd = vxBase - w * 0.13 - 160;
      grove = [];
      for (let x = rand(-20, 10); x < groveEnd; x += rand(28, 60)) grove.push({ x, hgt: rand(60, 150) * Math.min(1, h / 800), lean: rand(-0.12, 0.12), seed: rand(0, 10) });
      // skyline: a little neon city on each side of the sun
      skyline = [];
      for (const side of [-1, 1]) {
        let x = vxBase + side * w * 0.13;
        for (let i = 0; i < 9; i++) {
          const bw = rand(10, 22), bh = rand(14, 52) * (1 - i * 0.06);
          skyline.push({ x: side > 0 ? x : x - bw, bw, bh, lit: Array.from({ length: 6 }, () => Math.random()) });
          x += side * (bw + rand(1, 5));
        }
      }
    },
    click(x, y) {
      ripples.push({ x, y, r: 0 });
    },
    frame({ ctx, t, mouse: m }) {
      const hy = horizonY();
      // vanishing point (and sun) sit behind the save point on wide screens; it follows the cursor a little
      const vx = (w > 900 ? w * 0.72 : w / 2) + (m.active ? m.nx : 0) * w * 0.12;

      // stars
      ctx.fillStyle = '#ffffff';
      for (const s of stars) {
        ctx.globalAlpha = 0.3 + Math.sin(t * 2 + s.x) * 0.25;
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
      if (!shoot && Math.random() < 0.004) shoot = { x: rand(0, w), y: rand(0, h * 0.3), life: 1 };
      if (shoot) {
        ctx.globalAlpha = shoot.life;
        ctx.strokeStyle = cyan;
        ctx.beginPath();
        ctx.moveTo(shoot.x, shoot.y);
        ctx.lineTo(shoot.x - 60, shoot.y - 20);
        ctx.stroke();
        shoot.x += 9;
        shoot.y += 3;
        shoot.life -= 0.03;
        if (shoot.life <= 0) shoot = null;
      }

      // sun
      const sunR = Math.min(w, h) * 0.2;
      const sx = vx, sy = hy - sunR * 0.35;
      const near = m.active ? Math.max(0, 1 - Math.hypot(m.x - sx, m.y - sy) / (sunR * 2.5)) : 0;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, sunR, 0, Math.PI * 2);
      ctx.clip();
      const sg = ctx.createLinearGradient(0, sy - sunR, 0, sy + sunR);
      sg.addColorStop(0, '#ffd36e');
      sg.addColorStop(0.55, pink);
      sg.addColorStop(1, purple);
      ctx.globalAlpha = 0.55 + near * 0.35;
      ctx.fillStyle = sg;
      ctx.fillRect(sx - sunR, sy - sunR, sunR * 2, sunR * 2);
      // stripes
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 7; i++) {
        const y = sy + i * sunR * 0.14 + ((t * 8) % (sunR * 0.14));
        ctx.fillRect(sx - sunR, y, sunR * 2, 2 + i * 1.2);
      }
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      if (near) {
        const glow = ctx.createRadialGradient(sx, sy, sunR * 0.8, sx, sy, sunR * 2);
        glow.addColorStop(0, `rgba(255,79,216,${0.25 * near})`);
        glow.addColorStop(1, 'rgba(255,79,216,0)');
        ctx.fillStyle = glow;
        ctx.globalAlpha = 1;
        ctx.fillRect(sx - sunR * 2, sy - sunR * 2, sunR * 4, sunR * 4);
      }

      // mountains
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#12052a';
      ctx.strokeStyle = cyan;
      ctx.lineWidth = 1.5;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        const base = side < 0 ? 0 : w;
        ctx.moveTo(base, hy);
        const peaks = 5;
        for (let i = 0; i <= peaks; i++) {
          const px = base + side * (i / peaks) * w * 0.42;
          const py = hy - (i % 2 ? h * 0.1 + Math.sin(i * 7) * h * 0.03 : h * 0.03);
          ctx.lineTo(px, py);
        }
        ctx.lineTo(base + side * w * 0.42, hy);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.5;
        ctx.stroke();
        ctx.globalAlpha = 0.9;
      }

      // the grove: dark dunes and palm silhouettes, no neon, just shapes against the sunset
      if (grove.length) {
        const gEnd = grove[grove.length - 1].x + 60;
        // a low sunset haze behind them so the silhouettes read
        const hz = ctx.createLinearGradient(0, hy - h * 0.22, 0, hy);
        hz.addColorStop(0, 'rgba(255,79,216,0)');
        hz.addColorStop(1, 'rgba(255,79,216,0.22)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = hz;
        ctx.fillRect(0, hy - h * 0.22, gEnd + 80, h * 0.22);
        ctx.fillStyle = '#0a0216';
        ctx.beginPath();
        ctx.moveTo(-10, hy);
        for (let x = -10; x <= gEnd; x += 20) ctx.lineTo(x, hy - 10 - Math.sin(x * 0.02) * 6 - Math.sin(x * 0.053) * 4);
        ctx.lineTo(gEnd + 40, hy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#07010f';
        ctx.globalAlpha = 0.95;
        for (const p of grove) drawPalm(ctx, p.x, hy - 6, p.hgt, p.lean, t, p.seed);
      }

      // city skyline on the horizon, windows flickering
      for (const b of skyline) {
        const bx = b.x + (vx - (w > 900 ? w * 0.72 : w / 2)) * 0.6;
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = '#1a0838';
        ctx.fillRect(bx, hy - b.bh, b.bw, b.bh);
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = purple;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, hy - b.bh + 0.5, b.bw - 1, b.bh);
        for (let k = 0; k < b.lit.length; k++) {
          const on = Math.sin(t * 0.7 + b.lit[k] * 40) > -0.2;
          if (!on) continue;
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = b.lit[k] > 0.5 ? cyan : pink;
          ctx.fillRect(bx + 3 + (k % 2) * (b.bw / 2 - 2), hy - b.bh + 5 + Math.floor(k / 2) * 7, 2, 2);
        }
      }
      // tiny palms along the horizon
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#0a0118';
      for (const p of farPalms) drawPalm(ctx, p.x, hy + 1, p.hgt, 0, t, p.x);

      // grid floor
      ctx.fillStyle = 'rgba(13,2,33,0.85)';
      ctx.fillRect(0, hy, w, h - hy);
      ctx.strokeStyle = pink;
      ctx.lineWidth = 1;
      const scroll = (t * 0.6) % 1;
      for (let i = 0; i < 18; i++) {
        const z = (i + 1 - scroll) / 18; // 0 (horizon) … 1 (near)
        const y = hy + Math.pow(z, 2.2) * (h - hy);
        ctx.globalAlpha = 0.15 + z * 0.6;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let i = -14; i <= 14; i++) {
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.moveTo(vx + i * 8, hy);
        ctx.lineTo(vx + i * w * 0.14, h);
        ctx.stroke();
      }
      // ripples where you clicked: flattened by perspective on the grid, round in the sky
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.r += 10;
        const onGrid = r.y > hy;
        const z = onGrid ? (r.y - hy) / (h - hy) : 0; // 0 at the horizon … 1 at the bottom
        const flat = onGrid ? 0.12 + z * 0.3 : 1;
        const grow = onGrid ? 0.4 + z * 0.9 : 0.6;
        const rr = r.r * grow;
        ctx.globalAlpha = Math.max(0, 1 - r.r / 700);
        ctx.strokeStyle = cyan;
        ctx.lineWidth = onGrid ? 1.5 + z * 1.5 : 2;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rr, rr * flat, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (r.r > 700) ripples.splice(i, 1);
      }

      // a car driving off into the sunset
      nextCar -= 1 / 60;
      if (!car && nextCar <= 0) {
        car = { z: 1, lane: rand(-0.5, 0.5) };
        nextCar = rand(10, 22);
      }
      if (car) {
        car.z -= 0.004;
        const y = hy + Math.pow(car.z, 2.2) * (h - hy);
        const x = vx + car.lane * w * 0.5 * car.z;
        const s = 3 + car.z * 12;
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ff2b4a';
        ctx.shadowColor = '#ff2b4a';
        ctx.shadowBlur = 12;
        ctx.fillRect(x - s * 1.2, y - s * 0.3, s * 0.7, s * 0.3);
        ctx.fillRect(x + s * 0.5, y - s * 0.3, s * 0.7, s * 0.3);
        ctx.shadowBlur = 0;
        if (car.z <= 0.02) car = null;
      }

      // palm trees, at different depths
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#0a0118';
      for (const p of palms) drawPalm(ctx, p.x, h, p.hgt, p.lean + (m.active ? m.nx * 0.03 : 0), t, p.seed, 2.5);
      ctx.globalAlpha = 1;
    },
  };
}
