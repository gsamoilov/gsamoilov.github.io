/**
 * Crimson: rising embers.
 * - moving the cursor sheds a trail of sparks that fall and fade
 * - hold the mouse button: embers swirl into a vortex around the cursor; release and they scatter
 * - click: an ember firework
 * - now and then a wisp drifts by; get close and it follows you for a moment, then flits away
 */
import { bit, rand, pick, stepBits, type Bit, type Effect } from './kit';

interface Ember { x: number; y: number; vx: number; vy: number; r: number; a: number; seed: number; c: string }

export default function embers(colors: string[]): Effect {
  let w = 0, h = 0;
  let list: Ember[] = [];
  let sparks: Bit[] = [];
  let wisp: { x: number; y: number; vx: number; vy: number; follow: number; life: number } | null = null;
  let nextWisp = 12;
  let wasDown = false;
  const spawn = (initial: boolean): Ember => ({
    x: rand(0, w), y: initial ? rand(0, h) : h + 10, vx: 0, vy: -rand(0.3, 0.9), r: rand(0.8, 2.4), a: rand(0.4, 0.95), seed: Math.random() * 100, c: pick(colors),
  });

  const glowDot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, a: number) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = c;
    ctx.shadowColor = c;
    ctx.shadowBlur = r * 5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      list = Array.from({ length: Math.min(110, Math.round((w * h) / 15000)) }, () => spawn(true));
    },
    click(x, y) {
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * Math.PI * 2 + rand(-0.1, 0.1), s = rand(2, 6.5);
        sparks.push(bit({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, decay: rand(0.012, 0.025), r: rand(1, 2.4), c: pick(colors) }));
      }
    },
    frame({ ctx, t, mouse: m }) {
      // cursor spark trail
      const speed = Math.hypot(m.vx, m.vy);
      if (m.active && speed > 2 && Math.random() < Math.min(1, speed / 12)) {
        sparks.push(bit({ x: m.x, y: m.y, vx: rand(-0.6, 0.6) - m.vx * 0.05, vy: rand(-1, 0.2), decay: rand(0.02, 0.04), r: rand(0.8, 1.8), c: pick(colors) }));
      }
      // vortex while held; scatter on release
      const released = wasDown && !m.down;
      wasDown = m.down;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (m.down && m.active) {
          const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy) || 1;
          if (d < 320) {
            const pull = 0.25 * (1 - d / 320);
            p.vx += (dx / d) * pull + (-dy / d) * 0.6 * (1 - d / 320);
            p.vy += (dy / d) * pull + (dx / d) * 0.6 * (1 - d / 320);
          }
        } else if (released) {
          const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1;
          if (d < 320) {
            p.vx += (dx / d) * 6 * (1 - d / 320);
            p.vy += (dy / d) * 6 * (1 - d / 320);
          }
        }
        p.vx = p.vx * 0.95 + Math.sin(t * 1.2 + p.seed) * 0.02;
        p.vy = p.vy * 0.96 - 0.03;
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -12 || p.x < -30 || p.x > w + 30) list[i] = spawn(false);
        glowDot(ctx, p.x, p.y, p.r, p.c, p.a * (0.6 + Math.sin(t * 9 + p.seed) * 0.4));
      }

      // the wisp
      nextWisp -= 1 / 60;
      if (!wisp && nextWisp <= 0) {
        const fromLeft = Math.random() < 0.5;
        wisp = { x: fromLeft ? -20 : w + 20, y: rand(h * 0.2, h * 0.8), vx: fromLeft ? 1.4 : -1.4, vy: 0, follow: 0, life: 1 };
        nextWisp = rand(25, 45);
      }
      if (wisp) {
        const wd = Math.hypot(m.x - wisp.x, m.y - wisp.y);
        if (m.active && wd < 200 && wisp.follow < 4) wisp.follow += 1 / 60;
        if (wisp.follow > 0 && wisp.follow < 4) {
          // follow the cursor, orbiting it a little
          const tx = m.x + Math.cos(t * 3) * 40, ty = m.y + Math.sin(t * 3) * 30;
          wisp.vx += (tx - wisp.x) * 0.004;
          wisp.vy += (ty - wisp.y) * 0.004;
          wisp.vx *= 0.94;
          wisp.vy *= 0.94;
        } else if (wisp.follow >= 4) {
          // bored: dart off upwards
          wisp.vy -= 0.08;
          wisp.vx *= 1.01;
        }
        wisp.vy += Math.sin(t * 2.3) * 0.03;
        wisp.x += wisp.vx;
        wisp.y += wisp.vy;
        for (let k = 0; k < 2; k++) sparks.push(bit({ x: wisp.x, y: wisp.y, vx: rand(-0.4, 0.4), vy: rand(-0.2, 0.6), decay: 0.03, r: rand(1, 2), c: colors[0] }));
        glowDot(ctx, wisp.x, wisp.y, 6, '#ffe0e6', 0.95);
        glowDot(ctx, wisp.x, wisp.y, 12, colors[0], 0.25);
        if (wisp.x < -60 || wisp.x > w + 60 || wisp.y < -60 || wisp.y > h + 60) wisp = null;
      }

      sparks = stepBits(sparks, 0.06, 0.985);
      for (const s of sparks) glowDot(ctx, s.x, s.y, s.r, s.c, s.life);
      ctx.globalAlpha = 1;
    },
  };
}
