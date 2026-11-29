/**
 * Synthwave: an outrun sunset.
 * - striped neon sun on the horizon, mountains, palm trees, a perspective grid rolling towards you
 * - the vanishing point follows the cursor (parallax), the sun glows brighter when you're near it
 * - click: a neon ripple spreads across the grid
 * - a car's taillights now and then drive off towards the horizon; shooting stars overhead
 */
import { rand, type Effect } from './kit';

export default function synthwave(colors: string[]): Effect {
  let w = 0, h = 0;
  let stars: { x: number; y: number; r: number }[] = [];
  const ripples: { x: number; r: number }[] = [];
  let car: { z: number; lane: number } | null = null;
  let nextCar = 5;
  let shoot: { x: number; y: number; life: number } | null = null;
  const [pink, purple, cyan] = colors;

  const horizonY = () => h * 0.66;

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      stars = Array.from({ length: 90 }, () => ({ x: rand(0, w), y: rand(0, h * 0.6), r: rand(0.4, 1.4) }));
    },
    click(x, y) {
      void y;
      ripples.push({ x, r: 0 });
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
      // ripples on the grid
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.r += 10;
        ctx.globalAlpha = Math.max(0, 1 - r.r / 700);
        ctx.strokeStyle = cyan;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(r.x, h - (h - hy) * 0.35, r.r, r.r * 0.22, 0, 0, Math.PI * 2);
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

      // palm trees on the edges
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#0a0118';
      ctx.fillStyle = '#0a0118';
      for (const [px, ph] of [[w * 0.06, h * 0.5], [w * 0.94, h * 0.44]] as [number, number][]) {
        const sway = Math.sin(t * 0.8 + px) * 6 + (m.active ? m.nx * 10 : 0);
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(px, h);
        ctx.quadraticCurveTo(px + 10, h - ph * 0.5, px + sway, h - ph);
        ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + 0.3;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(px + sway, h - ph);
          ctx.quadraticCurveTo(px + sway + Math.cos(a) * 40, h - ph - 20 + Math.sin(a) * 10, px + sway + Math.cos(a) * 75, h - ph + 25 + Math.sin(a) * 25);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}
