/**
 * Frost: a winter forest at night.
 * - an aurora shimmering across the top
 * - snowy pine trees along the bottom; brush past them and they sway and shed snow
 * - snowfall that your mouse movement blows around like wind
 * - click: throw a snowball that arcs up and splats where you clicked
 * - every so often a rabbit hops across the snow
 */
import { bit, clamp, rand, stepBits, Swayer, type Bit, type Effect } from './kit';

interface Flake { x: number; y: number; vx: number; vy: number; r: number; a: number }

export default function winter(colors: string[]): Effect {
  let w = 0, h = 0;
  let flakes: Flake[] = [];
  let trees: (Swayer & { layer: number; snowCap: number })[] = [];
  let puffs: Bit[] = [];
  let balls: { x: number; y: number; vx: number; vy: number; left: number }[] = [];
  let rabbit: { x: number; dir: number; hop: number; speed: number } | null = null;
  let nextRabbit = 10;
  let wind = 0;

  const ground = () => h - 40;

  const drawPine = (ctx: CanvasRenderingContext2D, tr: Swayer & { layer: number }) => {
    const { x, baseY, height: H, width: W, angle } = tr;
    ctx.save();
    ctx.translate(x, baseY);
    ctx.rotate(angle);
    const dark = tr.layer === 0 ? '#0b1724' : '#0f2133';
    ctx.fillStyle = '#1b2a38';
    ctx.fillRect(-W * 0.05, -H * 0.12, W * 0.1, H * 0.12);
    for (let i = 0; i < 4; i++) {
      const tierY = -H * 0.12 - i * H * 0.22;
      const tierW = W * (1 - i * 0.2);
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(-tierW / 2, tierY);
      ctx.lineTo(tierW / 2, tierY);
      ctx.lineTo(0, tierY - H * 0.34);
      ctx.closePath();
      ctx.fill();
      // snow on the tier
      ctx.fillStyle = '#e8f3ff';
      ctx.globalAlpha = tr.layer === 0 ? 0.55 : 0.8;
      ctx.beginPath();
      ctx.moveTo(-tierW * 0.36, tierY - H * 0.08);
      ctx.quadraticCurveTo(0, tierY - H * 0.16, tierW * 0.36, tierY - H * 0.08);
      ctx.lineTo(0, tierY - H * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      flakes = Array.from({ length: Math.min(150, Math.round((w * h) / 10000)) }, () => ({ x: rand(0, w), y: rand(0, h), vx: 0, vy: rand(0.4, 1.3), r: rand(0.8, 2.8), a: rand(0.5, 1) }));
      trees = [];
      const count = Math.max(6, Math.round(w / 110));
      for (let layer = 0; layer < 2; layer++) {
        for (let i = 0; i < count; i++) {
          const H = layer === 0 ? rand(120, 190) : rand(150, 240);
          const t = new Swayer(rand(0, w), ground() + (layer === 0 ? -6 : 8), H, H * 0.55) as Swayer & { layer: number; snowCap: number };
          t.layer = layer;
          t.snowCap = 1;
          trees.push(t);
        }
      }
    },
    click(x, y) {
      // thrown from the bottom of the screen on a real arc that lands exactly where you clicked
      const T = 42, g = 0.35, x0 = w / 2, y0 = h + 10;
      balls.push({ x: x0, y: y0, vx: (x - x0) / T, vy: (y - y0 - 0.5 * g * T * T) / T, left: T });
    },
    frame({ ctx, t, mouse: m }) {
      // aurora
      for (let band = 0; band < 3; band++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 20) {
          const y = h * (0.12 + band * 0.06) + Math.sin(x * 0.006 + t * 0.4 + band) * 30 + Math.sin(x * 0.013 - t * 0.3) * 15;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineTo(w, 0);
        ctx.lineTo(0, 0);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, 0, 0, h * 0.4);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, band === 1 ? 'rgba(120,180,255,0.07)' : 'rgba(110,255,200,0.07)');
        ctx.fillStyle = g;
        ctx.globalAlpha = 0.7 + Math.sin(t * 0.7 + band) * 0.3;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // wind from mouse movement
      wind = wind * 0.96 + clamp(m.active ? m.vx : 0, -30, 30) * 0.02;
      for (const f of flakes) {
        const near = m.active ? Math.max(0, 1 - Math.hypot(f.x - m.x, f.y - m.y) / 220) : 0;
        f.vx = f.vx * 0.96 + wind * 0.08 + m.vx * near * 0.05 + Math.sin(t + f.y * 0.02) * 0.02;
        f.vy = f.vy * 0.98 + 0.02 * (0.5 + f.r / 3) + m.vy * near * 0.03;
        f.x += f.vx;
        f.y += f.vy;
        if (f.y > h + 5) { f.y = -5; f.x = rand(0, w); }
        if (f.x < -10) f.x = w + 10;
        if (f.x > w + 10) f.x = -10;
        ctx.globalAlpha = f.a;
        ctx.fillStyle = colors[0];
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // snowy ground
      ctx.globalAlpha = 1;
      const gg = ctx.createLinearGradient(0, ground() - 10, 0, h);
      gg.addColorStop(0, '#c9daeb');
      gg.addColorStop(1, '#7f95ad');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.moveTo(0, ground());
      for (let x = 0; x <= w; x += 40) ctx.lineTo(x, ground() + Math.sin(x * 0.01) * 6);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.globalAlpha = 0.35;
      ctx.fill();
      ctx.globalAlpha = 1;

      // trees
      for (const tr of trees) {
        const hit = tr.update(m, t);
        if (hit > 0.01) {
          for (let i = 0; i < Math.round(hit * 120); i++) {
            puffs.push(bit({ x: tr.x + rand(-tr.width / 2, tr.width / 2), y: tr.baseY - rand(tr.height * 0.2, tr.height), vx: rand(-1, 1) + m.vx * 0.05, vy: rand(-0.5, 0.5), decay: rand(0.012, 0.025), r: rand(1, 2.6), c: '#ffffff' }));
          }
        }
        drawPine(ctx, tr);
      }

      // snowballs
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.vy += 0.35;
        b.x += b.vx;
        b.y += b.vy;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
        ctx.fill();
        b.left -= 1;
        if (b.left <= 0) {
          for (let k = 0; k < 30; k++) {
            const a = rand(0, Math.PI * 2), s = rand(1, 5);
            puffs.push(bit({ x: b.x, y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, decay: rand(0.015, 0.03), r: rand(1.5, 3.5), c: '#ffffff' }));
          }
          balls.splice(i, 1);
        }
      }

      puffs = stepBits(puffs, 0.08, 0.97);
      for (const p of puffs) {
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // rabbit
      nextRabbit -= 1 / 60;
      if (!rabbit && nextRabbit <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        rabbit = { x: dir > 0 ? -30 : w + 30, dir, hop: 0, speed: 2.2 };
        nextRabbit = rand(25, 45);
      }
      if (rabbit) {
        const r = rabbit;
        const scared = m.active && Math.abs(m.x - r.x) < 120 && m.y > ground() - 120;
        // speed eases up when startled and back down after, instead of snapping
        r.speed += ((scared ? 6 : 2.2) - r.speed) * (scared ? 0.06 : 0.025);
        const k = (r.speed - 2.2) / 3.8; // 0 calm … 1 running
        r.hop += 0.12 * (0.85 + k * 0.5);
        r.x += r.dir * r.speed;
        const y = ground() - Math.abs(Math.sin(r.hop)) * (18 + k * 12);
        ctx.save();
        ctx.translate(r.x, y);
        ctx.scale(r.dir, 1);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = '#f4f8ff';
        ctx.beginPath();
        ctx.ellipse(0, -8, 11, 8, 0, 0, Math.PI * 2);
        ctx.ellipse(9, -15, 5, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(9, -25, 2, 7, 0.2, 0, Math.PI * 2);
        ctx.ellipse(12, -24, 2, 7, 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (r.x < -60 || r.x > w + 60) rabbit = null;
      }
      ctx.globalAlpha = 1;
    },
  };
}
