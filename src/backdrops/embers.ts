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
  let heat = 0; // 0 → 1 as the vortex builds while the button is held
  let rings: { x: number; y: number; r: number; a: number }[] = []; // the blast when it's let go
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
    frame({ ctx, t, dt, mouse: m }) {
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

      // the vortex itself: a hot glow at the cursor and arcs of flame spinning round it, both building up
      const holding = m.down && m.active;
      if (released && heat > 0.25) rings.push({ x: m.x, y: m.y, r: 20, a: heat });
      heat = holding ? Math.min(1, heat + dt * 0.5) : Math.max(0, heat - dt * 3);
      if (heat > 0) {
        drawGlow(ctx, m.x, m.y, 5 + heat * 10, colors[0], heat * 0.7);
        ctx.lineCap = 'round';
        for (let k = 0; k < 3; k++) {
          const r = 34 + k * 26 + Math.sin(t * 3 + k) * 4, a0 = t * (4.2 - k * 0.9) + k * 2.1;
          ctx.strokeStyle = ['#ffd08a', colors[0], colors[1 % colors.length]][k];
          ctx.globalAlpha = heat * (0.95 - k * 0.2);
          ctx.lineWidth = 3.5 - k * 0.8;
          ctx.beginPath();
          ctx.arc(m.x, m.y, r * (0.6 + heat * 0.4), a0, a0 + 1.2 + heat * 1.4);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(m.x, m.y, r * (0.6 + heat * 0.4), a0 + Math.PI, a0 + Math.PI + 1.2 + heat * 1.4);
          ctx.stroke();
        }
        ctx.lineCap = 'butt';
        if (holding && Math.random() < heat) {
          // sparks flung off the edge of the spin
          const a = rand(0, Math.PI * 2), r = 40 + heat * 40;
          sparks.push(bit({ x: m.x + Math.cos(a) * r, y: m.y + Math.sin(a) * r, vx: -Math.sin(a) * 3, vy: Math.cos(a) * 3, decay: rand(0.03, 0.06), r: rand(0.8, 1.6), c: pick(colors) }));
        }
      }
      for (const g of rings) {
        g.r += dt * 520;
        ctx.strokeStyle = colors[0];
        ctx.globalAlpha = Math.max(0, g.a * (1 - g.r / 320)) * 0.6;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      rings = rings.filter((g) => g.r < 320);

      sparks = stepBits(sparks, 0.06, 0.985);
      for (const s of sparks) glowDot(ctx, s.x, s.y, s.r, s.c, s.life);
      ctx.globalAlpha = 1;
    },
  };
}
