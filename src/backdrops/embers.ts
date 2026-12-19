/**
 * Crimson: rising embers.
 * - moving the cursor sheds a trail of sparks that fall and fade
 * - hold the mouse button: embers swirl into a vortex around the cursor; release and they scatter
 * - click: an ember firework (ten in five seconds: the firestorm badge)
 */
import { badgeEvent, bit, drawGlow, rand, pick, stepBits, type Bit, type Effect } from './kit';

interface Ember { x: number; y: number; vx: number; vy: number; r: number; a: number; seed: number; c: string }

export default function embers(colors: string[]): Effect {
  let w = 0, h = 0;
  let list: Ember[] = [];
  let sparks: Bit[] = [];
  let booms: number[] = []; // recent firework times
  let wasDown = false;
  const spawn = (initial: boolean): Ember => ({
    x: rand(0, w), y: initial ? rand(0, h) : h + 10, vx: 0, vy: -rand(0.3, 0.9), r: rand(0.8, 2.4), a: rand(0.4, 0.95), seed: Math.random() * 100, c: pick(colors),
  });

  const glowDot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, a: number) => drawGlow(ctx, x, y, r, c, a);

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      list = Array.from({ length: Math.min(110, Math.round((w * h) / 15000)) }, () => spawn(true));
    },
    click(x, y) {
      // ten fireworks within five seconds
      const now = performance.now();
      booms = [...booms.filter((b) => now - b < 5000), now];
      if (booms.length >= 10) badgeEvent('firestorm');
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * Math.PI * 2 + rand(-0.1, 0.1), s = rand(2, 6.5);
        sparks.push(bit({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, decay: rand(0.012, 0.025), r: rand(1, 2.4), c: pick(colors) }));
      }
    },
    frame({ ctx, t, dt, mouse: m, home }) {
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

      sparks = stepBits(sparks, 0.06, 0.985);
      for (const s of sparks) glowDot(ctx, s.x, s.y, s.r, s.c, s.life);
      ctx.globalAlpha = 1;
    },
  };
}
