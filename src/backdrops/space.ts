/**
 * Void: deep space.
 * - three layers of stars with parallax that follow the cursor
 * - stars near the cursor link up into a constellation
 * - shooting stars; a ringed planet drifting in the corner
 * - click: a supernova shockwave that shoves stars outward (they drift back)
 * - rarely, far in the background: a small dark UFO wobbling past in a wave, or a spaceship (sometimes a convoy) cruising by
 */
import { badgeEvent, rand, pick, type Effect } from './kit';

interface Star { x: number; y: number; ox: number; oy: number; z: number; r: number; a: number; seed: number; c: string; px: number; py: number }

export default function space(colors: string[]): Effect {
  let w = 0, h = 0;
  let stars: Star[] = [];
  let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
  const waves: { x: number; y: number; r: number }[] = [];
  // distant visitors: rare, small and dark so they stay part of the background
  let visitor: { kind: 'ufo' | 'ship' | 'convoy'; x: number; y: number; y0: number; dir: number; speed: number; t: number; tilt: number } | null = null;
  let nextVisitor = 10; // the first visitor (always the UFO) comes ten seconds in
  let first = true;

  const drawUfo = (ctx: CanvasRenderingContext2D, x: number, y: number, t: number) => {
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#2a2f47';
    ctx.beginPath();
    ctx.ellipse(x, y, 13, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d4566';
    ctx.beginPath();
    ctx.ellipse(x, y - 2.5, 5.5, 4.5, 0, Math.PI, 0);
    ctx.fill();
    for (let k = -1; k <= 1; k++) {
      ctx.globalAlpha = Math.sin(t * 6 + k * 2) > 0 ? 0.7 : 0.15;
      ctx.fillStyle = '#9fffd0';
      ctx.fillRect(x + k * 6 - 0.75, y, 1.5, 1.5);
    }
  };
  const drawShip = (ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, size: number, t: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * size, size);
    // engine glow
    const flick = 0.6 + Math.sin(t * 30) * 0.15;
    const eg = ctx.createRadialGradient(-14, 0, 0, -14, 0, 9);
    eg.addColorStop(0, `rgba(150,190,255,${0.8 * flick})`);
    eg.addColorStop(1, 'rgba(150,190,255,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = eg;
    ctx.fillRect(-24, -9, 18, 18);
    // hull: a dark wedge
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#262b40';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-10, -5);
    ctx.lineTo(-13, -2);
    ctx.lineTo(-13, 2);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a5378';
    ctx.fillRect(-4, -1, 8, 1.2);
    ctx.restore();
  };

  return {
    dev: { Visitor: () => (nextVisitor = 0) },
    resize(nw, nh) {
      w = nw;
      h = nh;
      stars = Array.from({ length: Math.min(220, Math.round((w * h) / 7000)) }, () => {
        const z = Math.random(), x = rand(0, w), y = rand(0, h);
        return { x, y, ox: 0, oy: 0, z, r: rand(0.3, 1.5) * (0.5 + z), a: rand(0.35, 1), seed: rand(0, 100), c: pick(colors), px: x, py: y };
      });
    },
    click(x, y) {
      waves.push({ x, y, r: 0 });
      // tag the UFO and it bolts
      if (visitor?.kind === 'ufo' && Math.hypot(x - visitor.x, y - visitor.y) < 32) {
        visitor.speed = 9;
        badgeEvent('close-encounter');
      }
    },
    frame({ ctx, t, mouse: m }) {
      // planet
      const px = w * 0.86 - m.nx * 12, py = h * 0.2 - m.ny * 10;
      const pg = ctx.createRadialGradient(px - 18, py - 18, 4, px, py, 46);
      pg.addColorStop(0, colors[1]);
      pg.addColorStop(1, '#1a0f3a');
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = colors[1];
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(px, py, 70, 16, -0.35, 0, Math.PI * 2);
      ctx.stroke();

      // distant visitors (drawn before the stars, so they pass behind them)
      nextVisitor -= 1 / 60;
      if (!visitor && nextVisitor <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const r = Math.random();
        const kind = first || r < 0.45 ? 'ufo' : r < 0.8 ? 'ship' : 'convoy';
        first = false;
        const y0 = rand(h * 0.12, h * 0.55);
        visitor = { kind, x: dir > 0 ? -40 : w + 40, y: y0, y0, dir, speed: kind === 'ufo' ? rand(0.9, 1.3) : rand(1.4, 2.2), t: 0, tilt: rand(-0.12, 0.12) };
        nextVisitor = rand(45, 90);
      }
      if (visitor) {
        const v = visitor;
        v.t += 1 / 60;
        v.x += v.dir * v.speed;
        if (v.kind === 'ufo') {
          v.y = v.y0 + Math.sin(v.t * 1.6) * 28; // lazy wave
          drawUfo(ctx, v.x, v.y, t);
        } else {
          v.y = v.y0 + v.tilt * (v.x - (v.dir > 0 ? 0 : w)) * v.dir;
          drawShip(ctx, v.x, v.y, v.dir, 1, t);
          if (v.kind === 'convoy') {
            drawShip(ctx, v.x - v.dir * 34, v.y - 14, v.dir, 0.7, t + 1);
            drawShip(ctx, v.x - v.dir * 40, v.y + 12, v.dir, 0.7, t + 2);
          }
        }
        if (v.x < -120 || v.x > w + 120) visitor = null;
      }

      // shockwaves push stars
      for (const wv of waves) wv.r += 9;
      for (let i = waves.length - 1; i >= 0; i--) if (waves[i].r > Math.max(w, h)) waves.splice(i, 1);

      const near: Star[] = [];
      for (const s of stars) {
        for (const wv of waves) {
          const d = Math.hypot(s.x + s.ox - wv.x, s.y + s.oy - wv.y);
          if (Math.abs(d - wv.r) < 20) {
            const k = (1 - Math.abs(d - wv.r) / 20) * 6 * (0.5 + s.z);
            s.ox += ((s.x + s.ox - wv.x) / (d || 1)) * k;
            s.oy += ((s.y + s.oy - wv.y) / (d || 1)) * k;
          }
        }
        s.ox *= 0.96;
        s.oy *= 0.96;
        s.x += 0.02 + s.z * 0.04;
        if (s.x > w + 5) s.x = -5;
        s.px = s.x + s.ox - m.nx * 40 * s.z;
        s.py = s.y + s.oy - m.ny * 30 * s.z;
        const tw = 0.55 + Math.sin(t * (1 + s.z * 2) + s.seed) * 0.45;
        ctx.globalAlpha = s.a * tw;
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.arc(s.px, s.py, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (m.active && Math.hypot(s.px - m.x, s.py - m.y) < 150) near.push(s);
      }
      // constellation around the cursor
      if (near.length > 1) {
        ctx.strokeStyle = colors[1];
        ctx.lineWidth = 0.8;
        for (let i = 0; i < near.length; i++) {
          for (let j = i + 1; j < near.length; j++) {
            const d = Math.hypot(near[i].px - near[j].px, near[i].py - near[j].py);
            if (d < 90) {
              ctx.globalAlpha = (1 - d / 90) * 0.6;
              ctx.beginPath();
              ctx.moveTo(near[i].px, near[i].py);
              ctx.lineTo(near[j].px, near[j].py);
              ctx.stroke();
            }
          }
        }
      }
      // shockwave rings
      for (const wv of waves) {
        ctx.globalAlpha = Math.max(0, 0.5 - wv.r / 900);
        ctx.strokeStyle = colors[1];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(wv.x, wv.y, wv.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // shooting stars
      if (!shoot && Math.random() < 0.006) shoot = { x: rand(0, w * 0.7), y: rand(0, h * 0.4), vx: rand(8, 12), vy: rand(2, 4), life: 1 };
      if (shoot) {
        const s = shoot;
        const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 10, s.y - s.vy * 10);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = s.life;
        ctx.strokeStyle = g;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 10, s.y - s.vy * 10);
        ctx.stroke();
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.015;
        if (s.life <= 0) shoot = null;
      }

      ctx.globalAlpha = 1;
    },
  };
}
