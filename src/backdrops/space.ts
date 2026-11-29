/**
 * Void: deep space.
 * - three layers of stars with parallax that follow the cursor
 * - stars near the cursor link up into a constellation
 * - shooting stars; a ringed planet drifting in the corner
 * - click: a supernova shockwave that shoves stars outward (they drift back)
 * - now and then a UFO hovers over the cursor with its tractor beam, then zips off
 */
import { rand, pick, type Effect } from './kit';

interface Star { x: number; y: number; ox: number; oy: number; z: number; r: number; a: number; seed: number; c: string; px: number; py: number }

export default function space(colors: string[]): Effect {
  let w = 0, h = 0;
  let stars: Star[] = [];
  let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
  const waves: { x: number; y: number; r: number }[] = [];
  let ufo: { x: number; y: number; phase: 'in' | 'hover' | 'out'; t: number; dir: number } | null = null;
  let nextUfo = 18;

  return {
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

      // UFO
      nextUfo -= 1 / 60;
      if (!ufo && nextUfo <= 0 && m.active) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        ufo = { x: dir > 0 ? -60 : w + 60, y: rand(60, h * 0.3), phase: 'in', t: 0, dir };
        nextUfo = rand(30, 55);
      }
      if (ufo) {
        const u = ufo;
        u.t += 1 / 60;
        const target = { x: m.active ? m.x : w / 2, y: Math.max(70, (m.active ? m.y : h / 2) - 170) };
        if (u.phase === 'in') {
          u.x += (target.x - u.x) * 0.04;
          u.y += (target.y - u.y) * 0.04;
          if (Math.hypot(target.x - u.x, target.y - u.y) < 10 || u.t > 4) {
            u.phase = 'hover';
            u.t = 0;
          }
        } else if (u.phase === 'hover') {
          u.x += (target.x - u.x) * 0.06;
          u.y += (target.y - u.y) * 0.06 + Math.sin(t * 4) * 0.4;
          // tractor beam
          const bg = ctx.createLinearGradient(u.x, u.y, u.x, u.y + 170);
          bg.addColorStop(0, 'rgba(180,255,200,0.4)');
          bg.addColorStop(1, 'rgba(180,255,200,0)');
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.moveTo(u.x - 12, u.y + 6);
          ctx.lineTo(u.x + 12, u.y + 6);
          ctx.lineTo(u.x + 55, u.y + 175);
          ctx.lineTo(u.x - 55, u.y + 175);
          ctx.closePath();
          ctx.fill();
          if (u.t > 3) {
            u.phase = 'out';
            u.t = 0;
          }
        } else {
          u.x += u.dir * (4 + u.t * 14);
          u.y -= 1 + u.t * 3;
          if (u.x < -100 || u.x > w + 100 || u.y < -100) ufo = null;
        }
        if (ufo) {
          ctx.globalAlpha = 0.95;
          ctx.fillStyle = '#9aa3c4';
          ctx.beginPath();
          ctx.ellipse(u.x, u.y, 30, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(190,230,255,0.8)';
          ctx.beginPath();
          ctx.ellipse(u.x, u.y - 6, 13, 10, 0, Math.PI, 0);
          ctx.fill();
          for (let k = -2; k <= 2; k++) {
            ctx.fillStyle = Math.sin(t * 10 + k) > 0 ? '#ffe46b' : '#6bffb1';
            ctx.beginPath();
            ctx.arc(u.x + k * 11, u.y + 2, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}
